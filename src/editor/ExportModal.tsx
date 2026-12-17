import { Check, Copy, Download, FileText, Image as ImageIcon, Loader2, Share2, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { analyze } from '../lib/analysis'
import { FloorPlan } from '../components/FloorPlan'
import { Modal } from '../components/ui'
import { fmtArea, fmtLen, roomPolygon, wallsOf } from '../lib/geometry'
import { t } from '../lib/i18n'
import { db } from '../lib/db'
import { encodeShare, shareUrl } from '../lib/share'
import { useEditor } from '../store/editor'

const pad2 = (n: number) => String(n).padStart(2, '0')
const stamp = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`
}

function download(dataUrl: string, filename: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Turn the plan SVG into a PNG the user can send anywhere. */
async function svgToPng(svg: SVGSVGElement, scale = 3): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const box = svg.viewBox.baseVal
  const w = Math.max(1, box.width)
  const h = Math.max(1, box.height)
  clone.setAttribute('width', String(w))
  clone.setAttribute('height', String(h))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const markup = new XMLSerializer().serializeToString(clone)
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('svg-failed'))
    img.src = url
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * 220 * (scale / 3))
  canvas.height = Math.round(h * 220 * (scale / 3))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no-canvas')
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

export function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project)!
  const planRef = useRef<HTMLDivElement | null>(null)
  const [shot3d, setShot3d] = useState<string | null>(null)
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const shot = useEditor((s) => s.shot)
  const requestShot = useEditor((s) => s.requestShot)
  const [pendingHd, setPendingHd] = useState(false)

  const result = useMemo(() => analyze(project), [project])
  const walls = useMemo(() => wallsOf(roomPolygon(project.room)), [project.room])
  const items = project.design.furniture.filter((f) => !f.hidden)

  useEffect(() => {
    if (!open) return
    setCopied(false)
    setNote('')
    // the editor canvas keeps its last frame, so grab it before anything else
    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null
    try {
      setShot3d(canvas ? canvas.toDataURL('image/png') : null)
    } catch {
      setShot3d(null)
    }
    let alive = true
    encodeShare({ v: 1, name: project.name, room: project.room, design: project.design })
      .then((token) => { if (alive) setLink(shareUrl(token)) })
      .catch(() => { if (alive) setNote('مش قادرين نعمل لينك المشاركة على المتصفح ده.') })
    return () => { alive = false }
  }, [open, project])

  useEffect(() => {
    if (!pendingHd || !shot) return
    download(shot, `rattibha-room-hd-${stamp()}.png`)
    setPendingHd(false)
    setBusy('')
  }, [pendingHd, shot])

  const saveHd = () => {
    setPendingHd(true)
    setBusy('hd')
    requestShot()
  }

  const planPng = async () => {
    const svg = planRef.current?.querySelector('svg')
    if (!svg) return null
    return svgToPng(svg as SVGSVGElement)
  }

  const savePlan = async () => {
    setBusy('plan')
    try {
      const png = await planPng()
      if (png) download(png, `rattibha-plan-${stamp()}.png`)
      else setNote('مش عارفين نصدّر المخطط.')
    } catch {
      setNote('مش عارفين نصدّر المخطط على المتصفح ده.')
    } finally { setBusy('') }
  }

  const save3d = () => {
    if (!shot3d) { setNote('صورة 3D مش جاهزة — جرّب تفتح النافذة تاني.'); return }
    download(shot3d, `rattibha-room-${stamp()}.png`)
  }

  const report = async () => {
    setBusy('pdf')
    try {
      // his own photographed pieces that are in this design, for the appendix page
      const ownIds = new Set(items.map((f) => f.personalId).filter(Boolean) as string[])
      const ownPieces = ownIds.size
        ? (await db.personalFurniture.toArray()).filter((pf) => ownIds.has(pf.id) && pf.photo && pf.photoInReport !== false)
        : []
      const png = await planPng()
      const svgMarkup = planRef.current?.querySelector('svg')
        ? new XMLSerializer().serializeToString(planRef.current.querySelector('svg') as SVGSVGElement)
        : ''
      const rows = items.map((f) => `
        <tr><td>${f.name}</td>
        <td>${Math.round(f.size.width * 100)} × ${Math.round(f.size.depth * 100)} × ${Math.round(f.size.height * 100)}</td>
        <td>${(f.position.x).toFixed(2)} ، ${(f.position.z).toFixed(2)}</td>
        <td>${Math.round((f.rotationY * 180) / Math.PI)}°</td></tr>`).join('')
      const wallRows = result.walls.map((w) => `
        <tr><td>حيطة ${w.wallIndex + 1}</td><td>${w.length.toFixed(2)} م</td>
        <td>${w.doors + w.windows}</td><td>${w.occupied.toFixed(2)} م</td>
        <td>${w.free.toFixed(2)} م</td><td>${isFinite(w.nearest) ? Math.round(w.nearest * 100) + ' سم' : '—'}</td></tr>`).join('')
      const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${project.name} — تقرير رتّبها</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: "Cairo", "Segoe UI", system-ui, sans-serif; color: #1A222D; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  h2 { font-size: 13px; margin: 16px 0 6px; color: #0F5A49; }
  .sub { color: #6B7684; font-size: 11px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .box { border: 1px solid #E3DDD2; border-radius: 8px; padding: 8px; }
  .big { font-size: 15px; font-weight: 800; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border-bottom: 1px solid #EDE7DD; padding: 4px 3px; text-align: right; }
  th { color: #6B7684; font-weight: 700; }
  .num { direction: ltr; unicode-bidi: isolate; }
  svg { width: 100%; height: auto; }
  .foot { margin-top: 14px; color: #8A94A0; font-size: 9.5px; text-align: center; }
  img.shot { width: 100%; border-radius: 8px; border: 1px solid #E3DDD2; }
</style></head><body>
<h1>${project.name}</h1>
<div class="sub">تقرير قياسات وتصميم — رتّبها · ${new Date().toLocaleDateString('ar-EG')}</div>

<h2>الأوضة</h2>
<div class="grid">
  <div class="box"><div class="sub">مساحة الأرض</div><div class="big num">${fmtArea(result.floorArea)}</div></div>
  <div class="box"><div class="sub">حجم الأوضة</div><div class="big num">${result.volume.toFixed(1)} م³</div></div>
  <div class="box"><div class="sub">مساحة الحوائط</div><div class="big num">${fmtArea(result.wallArea)}</div></div>
  <div class="box"><div class="sub">ارتفاع السقف</div><div class="big num">${project.room.height.toFixed(2)} م</div></div>
</div>

<h2>المخطط</h2>
<div class="box">${svgMarkup}</div>

${shot3d ? `<h2>الأوضة بالتصميم</h2><img class="shot" src="${shot3d}" alt="صورة الأوضة">` : ''}

<h2>الحيط</h2>
<table><thead><tr><th>الحيطة</th><th>الطول</th><th>فتحات</th><th>مشغول</th><th>فاضي</th><th>أقرب قطعة</th></tr></thead>
<tbody>${wallRows}</tbody></table>

<h2>الفتحات</h2>
<table><thead><tr><th>النوع</th><th>الحيطة</th><th>العرض</th><th>الارتفاع</th><th>بعده عن أول الحيطة</th></tr></thead>
<tbody>${project.room.openings.map((o) => `<tr><td>${o.type === 'door' ? 'باب' : 'شباك'}</td><td>${o.wallIndex + 1}</td><td class="num">${Math.round(o.width * 100)} سم</td><td class="num">${Math.round(o.height * 100)} سم</td><td class="num">${Math.round(o.offset * 100)} سم</td></tr>`).join('') || '<tr><td colspan="5">مفيش فتحات مسجلة</td></tr>'}</tbody></table>

<h2>الأثاث (${items.length} قطعة)</h2>
<table><thead><tr><th>القطعة</th><th>العرض × العمق × الارتفاع (سم)</th><th>الموضع (م)</th><th>الدوران</th></tr></thead>
<tbody>${rows || '<tr><td colspan="4">لسه مفيش أثاث</td></tr>'}</tbody></table>

<h2>الملاحظات الهندسية</h2>
<table><tbody>${result.findings.map((f) => `<tr><td>${f.level === 'error' ? 'خطأ' : f.level === 'warn' ? 'تحذير' : 'سليم'}</td><td>${f.title}</td><td>${f.detail ?? ''}</td></tr>`).join('')}</tbody></table>

${ownPieces.length ? `<div style="page-break-before: always"></div>
<h2>ملحق صور قطعك</h2>
<div class="sub">دي القطع اللي صوّرتها بنفسك وحطيتها في التصميم. الصورة للتعريف، والمقاسات المكتوبة جنبها هي اللي محسوبة في التقرير.</div>
<div class="grid" style="margin-top:8px">
${ownPieces.map((pf) => `<div class="box">
  <img src="${pf.photo}" alt="${pf.name}" style="width:100%;max-height:70mm;object-fit:cover;border-radius:6px;border:1px solid #E3DDD2">
  <div class="big" style="margin-top:4px">${pf.name}</div>
  <div class="sub num">${Math.round(pf.size.width * 100)} × ${Math.round(pf.size.depth * 100)} × ${Math.round(pf.size.height * 100)} سم</div>
</div>`).join('')}
</div>` : ''}

<div class="foot">من صنع المهندس يوسف كرم · رتّبها</div>
</body></html>`
      const w = window.open('', '_blank')
      if (!w) { setNote('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرّب تاني.'); return }
      w.document.open()
      w.document.write(html)
      w.document.close()
      w.focus()
      setTimeout(() => { try { w.print() } catch { /* the user can still print from the tab */ } }, 400)
      setNote('اتفتح تقرير في تاب جديد — اختار «حفظ كـ PDF» من نافذة الطباعة.')
    } catch {
      setNote('حصلت مشكلة وإحنا بنجهّز التقرير.')
    } finally { setBusy('') }
  }

  const copyLink = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setNote('المتصفح مش سامح بالنسخ. اختار اللينك وانسخه بإيدك.')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="تصدير ومشاركة" wide>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-ink-200 p-2 dark:border-ink-700">
            <p className="mb-1 text-[11.5px] font-bold text-ink-600 dark:text-ink-200">المخطط</p>
            <div className="rounded-lg bg-white p-1" ref={planRef}>
              <FloorPlan room={project.room} design={project.design} className="h-40 w-full" fill="#FBF8F1" />
            </div>
          </div>
          <div className="rounded-xl border border-ink-200 p-2 dark:border-ink-700">
            <p className="mb-1 text-[11.5px] font-bold text-ink-600 dark:text-ink-200">الأوضة زي ما هي دلوقتي</p>
            {shot3d
              ? <img src={shot3d} alt="الأوضة" className="h-40 w-full rounded-lg object-cover" />
              : <div className="flex h-40 items-center justify-center rounded-lg bg-ink-100 text-[11px] text-ink-400 dark:bg-ink-800">الصورة مش جاهزة</div>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button onClick={savePlan} className="flex flex-col items-center gap-1 rounded-xl border border-ink-200 p-2 text-[11.5px] font-bold text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-200 dark:hover:bg-ink-800">
            {busy === 'plan' ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />} صورة المخطط
          </button>
          <button onClick={save3d} className="flex flex-col items-center gap-1 rounded-xl border border-ink-200 p-2 text-[11.5px] font-bold text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-200 dark:hover:bg-ink-800">
            <ImageIcon size={16} /> صورة الأوضة
          </button>
          <button onClick={report} className="flex flex-col items-center gap-1 rounded-xl border border-ink-200 p-2 text-[11.5px] font-bold text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-200 dark:hover:bg-ink-800">
            {busy === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />} تقرير PDF
          </button>
          <button onClick={copyLink} className="flex flex-col items-center gap-1 rounded-xl border border-ink-200 p-2 text-[11.5px] font-bold text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-200 dark:hover:bg-ink-800">
            {copied ? <Check size={16} className="text-emerald-600" /> : <Share2 size={16} />} {copied ? 'اتنسخ' : 'لينك مشاركة'}
          </button>
          <button onClick={saveHd} className="flex flex-col items-center gap-1 rounded-xl border border-brand-300 bg-brand-50/60 p-2 text-[11.5px] font-bold text-brand-800 hover:bg-brand-50 dark:border-brand-700 dark:bg-brand-900/20 dark:text-brand-200">
            {busy === 'hd' ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} صورة HD
          </button>
        </div>

        {link && (
          <div className="rounded-lg bg-ink-50 p-2 dark:bg-ink-800">
            <p className="text-[10.5px] font-bold text-ink-500 dark:text-ink-300">لينك المشاركة</p>
            <p dir="ltr" className="mt-0.5 truncate text-[10.5px] text-ink-400">{link}</p>
            <div className="mt-1 flex items-center gap-2">
              <button onClick={copyLink} className="flex items-center gap-1 text-[11px] font-bold text-brand-700 dark:text-brand-300">
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'اتنسخ' : 'انسخ'}
              </button>
              <span className="text-[10px] text-ink-400">
                التصميم كله جوه اللينك نفسه — مفيش سيرفر ومفيش بيانات عنك.
              </span>
            </div>
          </div>
        )}

        {note && <p className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">{note}</p>}

        <div className="rounded-lg border border-ink-200 p-2 text-[10.5px] leading-relaxed text-ink-400 dark:border-ink-700">
          <p className="font-bold text-ink-500 dark:text-ink-300">إيه اللي بيطلع من التصدير</p>
          <p>صورة المخطط PNG بدقة عالية، صورة الأوضة من الكاميرا الحالية، صورة HD بتتحسب بمعدل بكسل أعلى (الكاميرا اللي إنت عليها دلوقتي)، تقرير PDF بالعربي فيه المخطط والصورة وجداول القياسات والأثاث والملاحظات، ولينك مشاركة يفتح التصميم من غير حساب.</p>
          <p className="mt-1">مفيش تصدير موديل 3D (GLB) لسه، والتقرير بيطلع من نافذة الطباعة في المتصفح — اختار «حفظ كـ PDF».</p>
        </div>

        <div className="flex justify-end">
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-[12px] font-bold text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800">
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
