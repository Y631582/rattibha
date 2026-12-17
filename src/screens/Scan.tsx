import { AlertTriangle, ArrowRight, Camera, Check, Image as ImageIcon, Ruler } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Field, NumberInput, Select } from '../components/ui'
import { db } from '../lib/db'
import { fmtArea, polygonBounds, roomPolygon, wallsOf } from '../lib/geometry'
import { t } from '../lib/i18n'
import { newProject } from '../lib/project'
import type { Opening, RoomSpec } from '../lib/types'
import { analysePhoto, extractVideoFrames, readPhoto, roomFromWalls, scanViews, shrinkPhoto, type PhotoCheck, type ScanView, type VideoFrame } from '../lib/scan'
import { useSession } from '../lib/session'
import { uid } from '../lib/geometry'

type Shot = { dataUrl: string; thumb: string; check: PhotoCheck }

type OpenRow = {
  id: string
  type: 'door' | 'window'
  wall: number
  width: number
  height: number
  sill: number
  /** -1 means centred on the wall */
  offset: number
}

/** The room as it is being built, with the walls numbered in walking order. */
function WallOrder({ room }: { room: RoomSpec }) {
  const poly = roomPolygon(room)
  const walls = wallsOf(poly)
  const b = polygonBounds(poly)
  const pad = 0.6
  const w = b.maxX - b.minX + pad * 2
  const h = b.maxZ - b.minZ + pad * 2
  const tx = (x: number) => x - b.minX + pad
  const tz = (z: number) => z - b.minZ + pad
  const points = poly.map((p) => `${tx(p.x).toFixed(2)},${tz(p.z).toFixed(2)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="ترتيب الحيوط">
      <polygon points={points} fill="#F4EFE5" stroke="#0F5A49" strokeWidth={0.05} strokeLinejoin="round" />
      {walls.map((wall) => {
        const mx = (wall.a.x + wall.b.x) / 2 + wall.normal.x * 0.32
        const mz = (wall.a.z + wall.b.z) / 2 + wall.normal.z * 0.32
        const sx = (wall.a.x + wall.b.x) / 2 - wall.normal.x * 0.02
        const sz = (wall.a.z + wall.b.z) / 2 - wall.normal.z * 0.02
        return (
          <g key={wall.index}>
            <circle cx={tx(mx)} cy={tz(mz)} r={0.34} fill="#0F5A49" />
            <text x={tx(mx)} y={tz(mz)} textAnchor="middle" dominantBaseline="central"
              fontSize={0.46} fontWeight="700" fill="#fff" style={{ fontFamily: 'Cairo, sans-serif' }}>
              {wall.index + 1}
            </text>
            {/* walking direction */}
            <line x1={tx(sx)} y1={tz(sz)} x2={tx(mx + wall.normal.x * -0.05)} y2={tz(mz + wall.normal.z * -0.05)} stroke="#C08F2F" strokeWidth={0.03} />
          </g>
        )
      })}
    </svg>
  )
}

export function Scan() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [shots, setShots] = useState<Record<string, Shot>>({})
  const [shape, setShape] = useState<'rect' | 'lshape'>('rect')
  const [rectLens, setRectLens] = useState<number[]>([4, 4.5, 4, 4.5])
  const [lLens, setLLens] = useState<number[]>([5, 3.5, 2, 2.5, 3, 6])
  const [openingRows, setOpeningRows] = useState<OpenRow[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})
  const videoInput = useRef<HTMLInputElement | null>(null)
  const [frames, setFrames] = useState<VideoFrame[]>([])
  const [videoLen, setVideoLen] = useState(0)
  const [videoBusy, setVideoBusy] = useState(false)
  const [frameUse, setFrameUse] = useState<Record<number, string>>({})

  const wallCount = shape === 'lshape' ? 6 : 4
  const views: ScanView[] = useMemo(() => scanViews(wallCount), [wallCount])
  const required = views.filter((v) => !v.optional)
  const done = required.filter((v) => shots[v.id]).length
  const wallsDone = required.every((v) => shots[v.id])
  const activeLengths = shape === 'lshape' ? lLens : rectLens
  const built = useMemo(() => roomFromWalls(shape, activeLengths), [shape, activeLengths.join(',')])
  const total = required.length
  const wallLens = wallsOf(roomPolygon(built.room)).map((w) => w.length)
  const clampOffset = (offset: number, width: number, wallIndex: number) => {
    const max = Math.max(0, (wallLens[wallIndex] ?? 4) - width)
    return Math.min(Math.max(0, offset < 0 ? max / 2 : offset), max)
  }

  const addOpening = (type: 'door' | 'window') => setOpeningRows((rows) => [
    ...rows,
    {
      id: uid('op'),
      type,
      wall: type === 'door' ? 0 : Math.min(1, wallCount - 1),
      width: type === 'door' ? 0.9 : 1.2,
      height: type === 'door' ? 2.1 : 1.3,
      sill: type === 'door' ? 0 : 0.9,
      offset: -1,
    },
  ])
  const patchOpening = (id: string, patch: Partial<OpenRow>) =>
    setOpeningRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const removeOpening = (id: string) => setOpeningRows((rows) => rows.filter((r) => r.id !== id))
  const offsetOf = (r: OpenRow) => clampOffset(r.offset, r.width, r.wall)
  const clashes = useMemo(() => {
    const bad = new Set<string>()
    for (let i = 0; i < openingRows.length; i++) {
      for (let j = i + 1; j < openingRows.length; j++) {
        const a = openingRows[i]
        const b = openingRows[j]
        if (a.wall !== b.wall) continue
        const a0 = offsetOf(a)
        const b0 = offsetOf(b)
        if (a0 < b0 + b.width && b0 < a0 + a.width) {
          bad.add(a.id)
          bad.add(b.id)
        }
      }
    }
    return bad
  }, [openingRows, wallLens.join(',')])
  const labelOf = (r: OpenRow) => {
    const same = openingRows.filter((o) => o.type === r.type)
    const n = same.findIndex((o) => o.id === r.id) + 1
    return `${r.type === 'door' ? 'باب' : 'شباك'} ${n}`
  }

  const pick = async (viewId: string, file: File | undefined) => {
    if (!file) return
    setBusy(viewId)
    setError('')
    try {
      const { dataUrl, img } = await readPhoto(file)
      const check = analysePhoto(img)
      const thumb = shrinkPhoto(img) || dataUrl
      setShots((s) => ({ ...s, [viewId]: { dataUrl, thumb, check } }))
    } catch {
      setError('مش عارفين نقرا الصورة دي. جرّب صورة تانية.')
    } finally {
      setBusy(null)
    }
  }

  const takeVideo = async (file: File | undefined) => {
    if (!file) return
    setVideoBusy(true)
    setError('')
    try {
      const out = await extractVideoFrames(file, 8)
      setFrames(out.frames)
      setVideoLen(out.duration)
      setFrameUse({})
      if (out.frames.length === 0) setError('مش عارفين نطلّع لقطات من الفيديو ده. جرّب فيديو تاني.')
    } catch {
      setError('الفيديو مش بيتقرا. جرّب فيديو بصيغة MP4.')
    } finally {
      setVideoBusy(false)
    }
  }

  const useFrame = (index: number, viewId: string) => {
    setFrameUse((m) => ({ ...m, [index]: viewId }))
    const f = frames[index]
    if (!f || !viewId) return
    setShots((s) => ({ ...s, [viewId]: { dataUrl: f.dataUrl, thumb: f.thumb, check: f.check } }))
  }

  const create = async () => {
    if (!user) return
    setBusy('create')
    try {
      const room = { ...built.room, openings: [] as Opening[] }
      const walls = wallsOf(roomPolygon(room))
      for (const r of openingRows) {
        if (!walls[r.wall]) continue
        room.openings.push({
          id: uid('opn'),
          wallIndex: r.wall,
          type: r.type,
          offset: offsetOf(r),
          width: r.width,
          height: r.height,
          sill: r.type === 'window' ? r.sill : 0,
        })
      }
      const project = newProject(user.id, name.trim() || 'أوضة ممسوحة', '', room)
      await db.projects.add(project)
      const rows = Object.entries(shots).map(([viewId, shot]) => ({
        id: uid('scan'),
        projectId: project.id,
        viewId,
        label: openingRows.find((r) => `op-${r.id}` === viewId) ? labelOf(openingRows.find((r) => `op-${r.id}` === viewId)!) : undefined,
        dataUrl: shot.thumb || shot.dataUrl,
        brightness: shot.check.brightness,
        sharpness: shot.check.sharpness,
        createdAt: Date.now(),
      }))
      if (rows.length) await db.scans.bulkAdd(rows)
      navigate(`/app/p/${project.id}`)
    } catch {
      setError('حصلت مشكلة وإحنا بنحفظ المشروع. جرّب تاني.')
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-5">
      <button onClick={() => navigate('/app/new')} className="mb-3 flex items-center gap-1 text-[12.5px] font-bold text-ink-500 dark:text-ink-300">
        <ArrowRight size={15} /> رجوع
      </button>

      <h1 className="text-[20px] font-extrabold text-ink-900 dark:text-white">مسح الأوضة بالصور</h1>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-500 dark:text-ink-300">
        هنمشي على الأوضة حيطة حيطة، وتصوّر كل واحدة. الصور بتتحفظ مع المشروع، والأبعاد اللي بتكتبها بنفسك هي اللي بتبني الأوضة — الكاميرا لوحدها مش بتقيس بالمليمتر، فمش بنبيعك وهم.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {([
          { id: 'rect' as const, title: 'أوضة مستطيلة', sub: '٤ حيوط' },
          { id: 'lshape' as const, title: 'أوضة على شكل L', sub: '٦ حيوط' },
        ]).map((o) => (
          <button
            key={o.id}
            onClick={() => setShape(o.id)}
            className={`rounded-xl border p-2.5 text-start transition ${shape === o.id ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-900/30' : 'border-ink-200 hover:border-ink-300 dark:border-ink-700'}`}
          >
            <span className="block text-[12.5px] font-bold text-ink-800 dark:text-ink-100">{o.title}</span>
            <span className="block text-[11px] text-ink-400">{o.sub}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-700">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <span className="num text-[12px] font-extrabold text-ink-600 dark:text-ink-200">{done} / {total}</span>
      </div>

      <div className="mt-4 space-y-2">
        {views.map((v) => {
          const shot = shots[v.id]
          return (
            <div key={v.id} className="surface rounded-xl p-3">
              <div className="flex items-start gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-ink-100 dark:bg-ink-800">
                  {shot ? (
                    <img src={shot.dataUrl} alt={v.label} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-300"><ImageIcon size={20} /></div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-bold text-ink-800 dark:text-ink-100">{v.label}</p>
                    {shot ? <Badge tone="ok">تم</Badge> : v.optional ? <Badge tone="neutral">اختياري</Badge> : <Badge tone="warn">ناقص</Badge>}
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-400">{v.hint}</p>
                  {shot?.check.warnings.map((w) => (
                    <p key={w} className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}
                    </p>
                  ))}
                  {shot && shot.check.warnings.length === 0 && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Check size={12} /> الصورة واضحة ({Math.round(shot.check.brightness)} إضاءة، {Math.round(shot.check.sharpness)} حدة)
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <Button
                    size="sm"
                    variant={shot ? 'secondary' : 'primary'}
                    onClick={() => inputs.current[v.id]?.click()}
                  >
                    <Camera size={14} /> {busy === v.id ? '…' : shot ? 'بدّل' : 'صوّر'}
                  </Button>
                  <input
                    ref={(el) => { inputs.current[v.id] = el }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    data-scan-input={v.id}
                    onChange={(e) => pick(v.id, e.target.files?.[0])}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="surface mt-4 rounded-xl p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-ink-800 dark:text-ink-100">فيديو لفة على الأوضة</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-400">
              امشي ببطء حوالين الأوضة ١٠–٢٠ ثانية والفيديو بيغطي الحيوط كلها. بنطلّع منه لقطات على جهازك — مفيش أي رفع لسيرفر.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => videoInput.current?.click()}>
            <Camera size={14} /> {videoBusy ? '…' : 'اختار فيديو'}
          </Button>
          <input
            ref={videoInput}
            type="file"
            accept="video/*"
            className="hidden"
            data-scan-input="video"
            onChange={(e) => takeVideo(e.target.files?.[0])}
          />
        </div>
        {videoBusy && <p className="mt-2 text-[11.5px] font-semibold text-ink-500 dark:text-ink-300">بنطلّع اللقطات من الفيديو…</p>}
        {!videoBusy && videoLen > 0 && (
          <p className="mt-2 text-[11.5px] text-ink-500 dark:text-ink-300">
            <span className="num font-bold">{videoLen.toFixed(1)}</span> ثانية — طلّعنا <span className="num font-bold">{frames.length}</span> لقطة.
            {videoLen < 5 && <span className="ms-1 font-semibold text-amber-700 dark:text-amber-300">الفيديو قصير، لف حوالين الأوضة بهدوء أكتر.</span>}
          </p>
        )}
        {frames.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {frames.map((f, i) => (
              <div key={i} className="overflow-hidden rounded-lg border border-ink-200 dark:border-ink-700">
                <img src={f.thumb} alt={`لقطة ${i + 1}`} className="h-20 w-full object-cover" />
                <div className="p-1">
                  <Select value={frameUse[i] ?? ''} onChange={(v) => useFrame(i, v)} className="h-8 text-[11px]">
                    <option value="">استخدمها في…</option>
                    {views.map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </Select>
                  <p className="mt-0.5 flex items-center justify-between text-[10px] text-ink-400">
                    <span className="num">{f.time.toFixed(1)} ث</span>
                    {f.check.warnings.length > 0 && <span className="font-semibold text-amber-700 dark:text-amber-300">{f.check.warnings.length} تحذير</span>}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="surface mt-4 rounded-xl p-3">
        <div className="flex items-center gap-1.5">
          <Ruler size={15} className="text-brand-600" />
          <p className="text-[13px] font-bold text-ink-800 dark:text-ink-100">أطوال الحيوط</p>
        </div>
        <p className="mt-0.5 text-[11.5px] text-ink-400">
          اكتب طول كل حيطة بالمتر زي ما قستها. لو الحيطة المقابلة مختلفة، بنقفل الأوضة على المتوسط ونقولك.
        </p>
        <div className="mt-2 flex items-center gap-3 rounded-lg bg-ink-50 p-2 dark:bg-ink-800">
          <div className="w-40 shrink-0"><WallOrder room={built.room} /></div>
          <p className="text-[11px] leading-relaxed text-ink-500 dark:text-ink-300">
            الأرقام دي هي ترتيب الحيوط وإنت بتلف حوالين الأوضة. اكتب الطول في الخانة اللي بنفس الرقم.
          </p>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {activeLengths.map((_, i) => (
            <Field key={i} label={`الحيطة ${i + 1}`}>
              <NumberInput
                value={activeLengths[i]}
                step={0.05}
                min={1}
                max={20}
                suffix="م"
                onChange={(v) => {
                  const setter = shape === 'lshape' ? setLLens : setRectLens
                  setter((prev) => {
                    const next = [...prev]
                    next[i] = Math.max(1, Math.min(20, v))
                    return next
                  })
                }}
              />
            </Field>
          ))}
        </div>
        <div className="mt-3 border-t border-ink-100 pt-2 dark:border-ink-700">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-bold text-ink-600 dark:text-ink-200">الفتحات</p>
            <div className="flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => addOpening('door')}>ضيف باب</Button>
              <Button size="sm" variant="secondary" onClick={() => addOpening('window')}>ضيف شباك</Button>
            </div>
          </div>
          {openingRows.length === 0 && (
            <p className="mt-1 text-[11px] text-ink-400">مفيش فتحات. ضيف باب أو شباك، وكل واحد تقدر تصوّره وتحدد مكانه على الحيطة.</p>
          )}
          <div className="mt-2 space-y-2">
            {openingRows.map((r) => {
              const shot = shots[`op-${r.id}`]
              const max = Math.round(Math.max(0, (wallLens[r.wall] ?? 4) - r.width) * 100)
              return (
                <div key={r.id} className={`rounded-lg border p-2 ${clashes.has(r.id) ? 'border-red-300 dark:border-red-800' : 'border-ink-200 dark:border-ink-700'}`}>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-bold text-ink-700 dark:text-ink-100">
                      {labelOf(r)}
                      {clashes.has(r.id) && <span className="text-[10px] font-semibold text-red-600 dark:text-red-300">فوق فتحة تانية</span>}
                    </span>
                    <button onClick={() => removeOpening(r.id)} className="text-[11px] font-bold text-red-600 dark:text-red-300">شيل</button>
                  </div>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    <Field label="الحيطة">
                      <Select value={String(r.wall)} onChange={(v) => patchOpening(r.id, { wall: Number(v) })}>
                        {activeLengths.map((_, i) => (
                          <option key={i} value={String(i)}>{`الحيطة ${i + 1}`}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="العرض">
                      <NumberInput value={Math.round(r.width * 100)} step={5} min={40} max={300} suffix="سم" onChange={(v) => patchOpening(r.id, { width: v / 100 })} />
                    </Field>
                    <Field label="الارتفاع">
                      <NumberInput value={Math.round(r.height * 100)} step={5} min={40} max={260} suffix="سم" onChange={(v) => patchOpening(r.id, { height: v / 100 })} />
                    </Field>
                  </div>
                  {r.type === 'window' && (
                    <div className="mt-1.5">
                      <Field label="ارتفاعه عن الأرض">
                        <NumberInput value={Math.round(r.sill * 100)} step={5} min={0} max={160} suffix="سم" onChange={(v) => patchOpening(r.id, { sill: v / 100 })} />
                      </Field>
                    </div>
                  )}
                  <div className="mt-1.5">
                    <Field label={`بعده عن أول الحيطة (${(wallLens[r.wall] ?? 0).toFixed(2)} م)`}>
                      <input
                        type="range" min={0} max={max} step={5}
                        value={Math.round(offsetOf(r) * 100)}
                        onChange={(e) => patchOpening(r.id, { offset: Number(e.target.value) / 100 })}
                        className="mb-1 w-full accent-brand-600"
                        data-scan-slider={r.id}
                      />
                    </Field>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-ink-100 dark:bg-ink-800">
                      {shot ? <img src={shot.thumb} alt={labelOf(r)} className="h-full w-full object-cover" /> : null}
                    </div>
                    <Button size="sm" variant={shot ? 'secondary' : 'ghost'} onClick={() => inputs.current[`op-${r.id}`]?.click()}>
                      <Camera size={13} /> {shot ? 'بدّل الصورة' : 'صوّره'}
                    </Button>
                    <input
                      ref={(el) => { inputs.current[`op-${r.id}`] = el }}
                      type="file" accept="image/*" capture="environment" className="hidden"
                      data-scan-input={`op-${r.id}`}
                      onChange={(e) => pick(`op-${r.id}`, e.target.files?.[0])}
                    />
                    {shot?.check.warnings.map((w) => (
                      <span key={w} className="flex items-start gap-1 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                        <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {w}
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          {clashes.size > 0 && (
            <p className="mt-1.5 text-[11px] font-semibold text-red-600 dark:text-red-300">
              في فتحتين واقفين فوق بعض على نفس الحيطة — حرّك واحدة منهم قبل ما تبدأ.
            </p>
          )}
        </div>
        <div className="mt-2 rounded-lg bg-ink-50 px-2.5 py-2 text-[11.5px] dark:bg-ink-800">
          <span className="text-ink-500 dark:text-ink-300">الأوضة: </span>
          <span className="num font-extrabold text-ink-800 dark:text-ink-50">{built.room.width.toFixed(2)} × {built.room.depth.toFixed(2)} م</span>
          <span className="text-ink-400"> · </span>
          <span className="num font-bold text-ink-700 dark:text-ink-200">{fmtArea(built.room.width * built.room.depth)}</span>
          {built.averaged && (
            <p className="mt-1 flex items-start gap-1 font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              الحيطة المقابلة فرقها {(built.mismatch * 100).toFixed(0)} سم — قفلناها على المتوسط.
            </p>
          )}
        </div>
      </div>

      <div className="surface mt-4 rounded-xl p-3">
        <Field label="اسم المشروع">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: أوضة نومي"
            className="h-10 w-full rounded-lg border border-ink-200 bg-white px-2 text-sm font-semibold text-ink-800 focus:border-brand-400 focus:outline-none dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100"
          />
        </Field>
      </div>

      {error && <p className="mt-3 text-[12px] font-semibold text-red-600 dark:text-red-300">{error}</p>}

      <div className="mt-4">
        <Button className="w-full" disabled={!wallsDone || busy === 'create' || clashes.size > 0} onClick={create}>
          {busy === 'create' ? t('common.loading') : wallsDone ? 'ابدأ التصميم' : `صوّر ${total - done} حيطة كمان`}
        </Button>
        {!wallsDone && <p className="mt-1.5 text-center text-[11px] text-ink-400">لازم صورة لكل حيطة ({wallCount}) قبل ما نبدأ.</p>}
      </div>
    </div>
  )
}
