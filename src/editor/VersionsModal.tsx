import { GitCompare, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DesignScene, defaultView, type CamView } from '../components/CompareScene'
import { Modal } from '../components/ui'
import { analyze } from '../lib/analysis'
import { db } from '../lib/db'
import { fmtArea, uid } from '../lib/geometry'
import type { DesignVersion } from '../lib/types'
import { useEditor } from '../store/editor'

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function VersionsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project)!
  const restore = useEditor((s) => s.restoreDesign)
  const [versions, setVersions] = useState<DesignVersion[]>([])
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [view, setView] = useState<CamView | null>(null)

  const load = useCallback(async () => {
    const rows = await db.versions.where('projectId').equals(project.id).toArray()
    rows.sort((a, b) => b.createdAt - a.createdAt)
    setVersions(rows)
  }, [project.id])

  useEffect(() => {
    if (!open) return
    setPicked([])
    setNote('')
    setView(defaultView(project.room))
    load().catch(() => setNote('مش عارفين نقرا النسخ المحفوظة.'))
  }, [open, load, project.room])

  const saveVersion = async (auto = false) => {
    setBusy(true)
    try {
      const name = auto ? 'قبل الاسترجاع' : label.trim() || `نسخة ${versions.length + 1}`
      await db.versions.add({
        id: uid('ver'),
        projectId: project.id,
        label: name,
        createdAt: Date.now(),
        room: JSON.parse(JSON.stringify(project.room)),
        design: JSON.parse(JSON.stringify(project.design)),
      })
      setLabel('')
      await load()
    } catch {
      setNote('حصلت مشكلة وإحنا بنحفظ النسخة.')
    } finally { setBusy(false) }
  }

  const doRestore = async (v: DesignVersion) => {
    setBusy(true)
    try {
      await saveVersion(true)
      restore(JSON.parse(JSON.stringify(v.room)), JSON.parse(JSON.stringify(v.design)))
      onClose()
    } catch {
      setNote('حصلت مشكلة وإحنا بنرجّع النسخة.')
    } finally { setBusy(false) }
  }

  const remove = async (v: DesignVersion) => {
    await db.versions.delete(v.id)
    setPicked((p) => p.filter((id) => id !== v.id))
    await load()
  }

  const togglePick = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]))

  const chosen = versions.filter((v) => picked.includes(v.id))
  const onMove = useCallback((v: CamView) => setView(v), [])

  return (
    <Modal open={open} onClose={onClose} title="نسخ التصميم" wide>
      <div className="space-y-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <p className="mb-1 text-[11px] font-bold text-ink-500 dark:text-ink-300">اسم النسخة</p>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={`نسخة ${versions.length + 1}`}
              className="h-9 w-full rounded-lg border border-ink-200 bg-white px-2 text-[13px] font-semibold text-ink-800 focus:border-brand-400 focus:outline-none dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100"
            />
          </div>
          <button
            onClick={() => saveVersion(false)}
            disabled={busy}
            className="flex h-9 items-center gap-1 rounded-lg bg-brand-600 px-3 text-[12px] font-bold text-white disabled:opacity-60"
          >
            <Save size={14} /> احفظ نسخة
          </button>
        </div>

        {versions.length === 0 && (
          <p className="rounded-lg bg-ink-50 px-2.5 py-2 text-[11.5px] text-ink-500 dark:bg-ink-800 dark:text-ink-300">
            لسه مفيش نسخ محفوظة. احفظ نسخة قبل أي تغيير كبير، وترجع لها في أي وقت.
          </p>
        )}

        <div className="max-h-56 space-y-1.5 overflow-y-auto scroll-thin">
          {versions.map((v) => {
            const on = picked.includes(v.id)
            return (
              <div key={v.id} className={`rounded-lg border p-2 ${on ? 'border-brand-400 bg-brand-50/50 dark:bg-brand-900/20' : 'border-ink-200 dark:border-ink-700'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-bold text-ink-800 dark:text-ink-100">{v.label}</p>
                    <p className="num text-[10.5px] text-ink-400">
                      {fmtDate(v.createdAt)} · {v.design.furniture.length} قطعة · {fmtArea(v.room.width * v.room.depth)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => togglePick(v.id)}
                      className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-bold ${on ? 'bg-brand-600 text-white' : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800'}`}
                    >
                      <GitCompare size={12} /> قارن
                    </button>
                    <button
                      onClick={() => doRestore(v)}
                      className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-bold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/30"
                    >
                      <RotateCcw size={12} /> استرجع
                    </button>
                    <button
                      onClick={() => remove(v)}
                      className="rounded-md px-1 py-1 text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/20"
                      aria-label="احذف النسخة"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {chosen.length === 2 && (
          <div className="rounded-xl border border-ink-200 p-2 dark:border-ink-700">
            <p className="mb-1 text-[11.5px] font-bold text-ink-600 dark:text-ink-200">مقارنة النسختين</p>
            <div className="grid grid-cols-2 gap-2">
              {chosen.map((v, i) => {
                const a = analyze({
                  id: 'v', userId: '', name: v.label, description: '', createdAt: 0, updatedAt: 0,
                  room: v.room, design: v.design, baseline: v.design,
                })
                return (
                  <div key={v.id} className="overflow-hidden rounded-lg border border-ink-100 dark:border-ink-700">
                    <div className="flex items-center justify-between px-1.5 py-1">
                      <span className="truncate text-[10.5px] font-bold text-ink-600 dark:text-ink-200">{v.label}</span>
                      <span className="num text-[10px] text-ink-400">{v.design.furniture.length} قطعة</span>
                    </div>
                    <div className="h-36 bg-[#F1EBDF]">
                      <DesignScene
                        room={v.room}
                        design={v.design}
                        view={view ?? defaultView(v.room)}
                        onMove={onMove}
                        id={`v-${i}`}
                      />
                    </div>
                    <div className="px-1.5 py-1 text-[10px] text-ink-500 dark:text-ink-300">
                      <span className="num">{fmtArea(a.floorArea)}</span> أرض · <span className="num">{a.utilization.toFixed(0)}%</span> استغلال
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-1 text-[10px] text-ink-400">اسحب في أي ناحية، والاتنين بيلفّوا بنفس الزاوية.</p>
          </div>
        )}

        {note && <p className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">{note}</p>}

        <p className="text-[10.5px] leading-relaxed text-ink-400">
          الاسترجاع بيحفظ تصميمك الحالي في نسخة اسمها «قبل الاسترجاع» الأول، فمش بتخسر حاجة. والنسخ بتتخزن على جهازك مع المشروع.
        </p>
      </div>
    </Modal>
  )
}
