import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { analyze } from '../lib/analysis'
import { fmtArea, fmtLen } from '../lib/geometry'
import { t } from '../lib/i18n'
import { walkingPath, type WalkPath } from '../lib/walk'
import { Field, NumberInput, Select } from '../components/ui'
import { useEditor } from '../store/editor'

const meters = (m: number) => `${m.toFixed(2)} م`
const cm = (m: number) => `${Math.round(m * 100)} سم`

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-ink-100 bg-white px-3 py-2.5 dark:border-ink-700 dark:bg-ink-800">
      <div className="text-[11px] font-semibold text-ink-400 dark:text-ink-300">{label}</div>
      <div className="num mt-0.5 text-[15px] font-extrabold text-ink-900 dark:text-white">{value}</div>
      {sub && <div className="num mt-0.5 text-[10.5px] text-ink-400">{sub}</div>}
    </div>
  )
}

export function AnalysisPanel() {
  const project = useEditor((s) => s.project)!
  const select = useEditor((s) => s.select)
  const result = useMemo(() => analyze(project), [project])
  const rules = result.rules
  const patchDesign = useEditor((s) => s.patchDesign)
  const beginChange = useEditor((s) => s.beginChange)
  const selectWall = useEditor((s) => s.selectWall)
  const selectedWall = useEditor((s) => s.selectedWall)

  const walkFrom = useEditor((s) => s.walkFrom)
  const walkTo = useEditor((s) => s.walkTo)
  const setWalkFrom = useEditor((s) => s.setWalkFrom)
  const setWalkTo = useEditor((s) => s.setWalkTo)
  const setWalkPath = useEditor((s) => s.setWalkPath)

  const pieces = project.design.furniture.filter((f) => !f.hidden)

  // the walk check is a real search over the floor, so it waits for the piece to
  // settle instead of running on every frame of a drag
  const [walk, setWalk] = useState<WalkPath | null>(null)
  useEffect(() => {
    if (!walkFrom || !walkTo || walkFrom === walkTo) {
      setWalk(null)
      return
    }
    const timer = setTimeout(() => setWalk(walkingPath(project, walkFrom, walkTo)), 200)
    return () => clearTimeout(timer)
  }, [project, walkFrom, walkTo])

  // the 3D scene draws the path from the store, so it has to hear about it
  useEffect(() => { setWalkPath(walk) }, [walk, setWalkPath])
  useEffect(() => () => setWalkPath(null), [setWalkPath])
  const nameOf = (id: string | null) => pieces.find((f) => f.id === id)?.name ?? ''

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-2 gap-2">
        <Stat label={t('analysis.floorArea')} value={fmtArea(result.floorArea)} />
        <Stat label={t('analysis.footprint')} value={fmtArea(result.footprint)} sub={`${result.utilization.toFixed(0)}% ${t('analysis.utilization')}`} />
        <Stat label={t('analysis.freeArea')} value={fmtArea(result.freeArea)} />
        <Stat label={t('analysis.volume')} value={`${result.volume.toFixed(1)} م³`} />
        <Stat label={t('analysis.wallArea')} value={fmtArea(result.wallArea)} />
        <Stat label={t('analysis.minGap')} value={result.minGap ? fmtLen(result.minGap) : '—'} />
      </div>

      <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[12px] font-bold text-ink-600 dark:text-ink-200">قواعد المسافات</p>
          <button
            onClick={() => { beginChange(); patchDesign({ rules: undefined }) }}
            className="text-[10.5px] font-bold text-brand-700 dark:text-brand-300"
          >
            القيم الافتراضية
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="المرور">
            <NumberInput value={Math.round(rules.walkway * 100)} step={5} min={20} suffix="سم"
              onChange={(v) => { beginChange(); patchDesign({ rules: { ...rules, walkway: Math.max(0.2, v / 100) } }) }} />
          </Field>
          <Field label="الباب">
            <NumberInput value={Math.round(rules.door * 100)} step={5} min={30} suffix="سم"
              onChange={(v) => { beginChange(); patchDesign({ rules: { ...rules, door: Math.max(0.3, v / 100) } }) }} />
          </Field>
          <Field label="الأدراج">
            <NumberInput value={Math.round(rules.drawer * 100)} step={5} min={20} suffix="سم"
              onChange={(v) => { beginChange(); patchDesign({ rules: { ...rules, drawer: Math.max(0.2, v / 100) } }) }} />
          </Field>
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-700">
        <div
          className="h-full rounded-full bg-brand-500 transition-all"
          style={{ width: `${Math.min(100, result.utilization)}%` }}
        />
      </div>
      <p className="-mt-2 text-[11px] text-ink-400">{t('analysis.hint')}</p>

      {/* wall by wall: what stands on it, how much is used, how much is left */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[12px] font-bold text-ink-600 dark:text-ink-200">مسافات الحيطة</p>
          <span className="text-[10.5px] text-ink-400">دوس على الحيطة عشان تختارها</span>
        </div>
        <div className="overflow-hidden rounded-xl border border-ink-200 dark:border-ink-700">
          <div className="grid grid-cols-3 gap-1 border-b border-ink-100 bg-ink-50 px-3 py-1.5 text-[10px] font-bold text-ink-400 dark:border-ink-700 dark:bg-ink-800">
            <span>مشغول</span>
            <span>فاضي</span>
            <span>أقرب قطعة</span>
          </div>
          <div className="divide-y divide-ink-100 dark:divide-ink-700">
            {result.walls.map((w) => {
              const tone = w.doorBlocked ? 'bg-red-500' : w.pieces.length > 0 && w.free < 0.3 ? 'bg-amber-500' : 'bg-emerald-500'
              return (
                <div key={w.wallIndex}>
                  <button
                    onClick={() => selectWall(w.wallIndex)}
                    className={`w-full px-3 py-2 text-right transition ${selectedWall === w.wallIndex ? 'bg-brand-50 dark:bg-brand-900/30' : 'hover:bg-ink-50 dark:hover:bg-ink-800'}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone}`} />
                      <span className="text-[12px] font-bold text-ink-700 dark:text-ink-100">حيطة {w.wallIndex + 1}</span>
                      <span className="num text-[10.5px] text-ink-400">{meters(w.length)}</span>
                      {w.doors > 0 && (
                        <span className="rounded bg-ink-100 px-1 py-0.5 text-[9.5px] font-bold text-ink-500 dark:bg-ink-700 dark:text-ink-200">باب {w.doors}</span>
                      )}
                      {w.windows > 0 && (
                        <span className="rounded bg-ink-100 px-1 py-0.5 text-[9.5px] font-bold text-ink-500 dark:bg-ink-700 dark:text-ink-200">شباك {w.windows}</span>
                      )}
                      {w.doorBlocked && (
                        <span className="rounded bg-red-100 px-1 py-0.5 text-[9.5px] font-bold text-red-700 dark:bg-red-900/40 dark:text-red-200">الباب مش بيفتح</span>
                      )}
                    </div>
                    <div className="mt-1 grid grid-cols-3 gap-1 text-[10.5px] text-ink-500 dark:text-ink-300">
                      <span className="num font-bold">{w.pieces.length ? meters(w.occupied) : '—'}</span>
                      <span className="num font-bold">{meters(w.free)}</span>
                      <span className="num font-bold">{isFinite(w.nearest) ? cm(w.nearest) : '—'}</span>
                    </div>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* can you walk between two pieces, and how wide is the tightest spot */}
      <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-bold text-ink-600 dark:text-ink-200">طريق الحركة</p>
          {(walkFrom || walkTo) && (
            <button
              onClick={() => { setWalkFrom(null); setWalkTo(null) }}
              className="text-[10.5px] font-bold text-brand-700 dark:text-brand-300"
            >
              امسح
            </button>
          )}
        </div>
        <p className="mt-0.5 text-[10.5px] text-ink-400">اختار قطعتين وشوف أضيق مسافة في الطريق بينهم.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Field label="من">
            <Select value={walkFrom ?? ''} onChange={(v) => setWalkFrom(v || null)}>
              <option value="">اختار قطعة</option>
              {pieces.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="إلى">
            <Select value={walkTo ?? ''} onChange={(v) => setWalkTo(v || null)}>
              <option value="">اختار قطعة</option>
              {pieces.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </Select>
          </Field>
        </div>

        {walk && !walk.reachable && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-2 text-[11.5px] font-semibold leading-relaxed text-red-800 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-200">
            مفيش طريق فاضي بين «{nameOf(walk.from)}» و«{nameOf(walk.to)}» — يا إما لازقين في بعض، يا إما حاجة سادة الطريق.
          </div>
        )}

        {walk && walk.reachable && (() => {
          const ok = walk.width >= rules.walkway
          return (
            <div className={`mt-2 rounded-lg border px-2.5 py-2 ${ok
              ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/40 dark:bg-emerald-900/20'
              : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-900/20'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold ${ok ? 'text-emerald-800 dark:text-emerald-200' : 'text-amber-800 dark:text-amber-200'}`}>أضيق مسافة في الطريق</span>
                <span className={`num text-[15px] font-extrabold ${ok ? 'text-emerald-800 dark:text-emerald-100' : 'text-amber-800 dark:text-amber-100'}`}>{cm(walk.width)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10.5px] text-ink-500 dark:text-ink-300">
                <span>طول الطريق <b className="num">{meters(walk.length)}</b></span>
                <span>قاعدة المرور <b className="num">{cm(rules.walkway)}</b></span>
              </div>
              <p className={`mt-1 text-[10.5px] font-semibold ${ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
                {ok ? 'الطريق مريح، أوسع من القاعدة.' : 'الطريق أضيق من قاعدة المرور — وسّعها أو حرّك حاجة.'}
              </p>
              <p className="mt-0.5 text-[10px] text-ink-400">الخط مرسوم على أرض الأوضة، والرقم عند أضيق نقطة.</p>
            </div>
          )
        })()}
      </div>

      <div>
        <p className="mb-2 text-[12px] font-bold text-ink-600 dark:text-ink-200">{t('analysis.findings')}</p>
        <div className="space-y-1.5">
          {result.findings.map((f) => {
            const isError = f.level === 'error'
            const isOk = f.level === 'ok'
            return (
              <div
                key={f.id}
                className={`rounded-xl border px-3 py-2 ${isError
                  ? 'border-red-200 bg-red-50/70 dark:border-red-900/40 dark:bg-red-900/20'
                  : isOk
                    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/40 dark:bg-emerald-900/20'
                    : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-900/20'}`}
              >
                <div className="flex items-start gap-2">
                  {isError ? <AlertTriangle size={14} className="mt-0.5 shrink-0 text-red-600 dark:text-red-300" />
                    : isOk ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                      : <Info size={14} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />}
                  <div className="min-w-0">
                    <p className={`text-[12.5px] font-bold ${isError ? 'text-red-800 dark:text-red-200' : isOk ? 'text-emerald-800 dark:text-emerald-200' : 'text-amber-800 dark:text-amber-200'}`}>{f.title}</p>
                    {f.detail && <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500 dark:text-ink-300">{f.detail}</p>}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {result.collisions.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11.5px] font-bold text-ink-500 dark:text-ink-300">القطع المتداخلة</p>
          {result.collisions.map((c) => (
            <button
              key={`${c.a}-${c.b}`}
              onClick={() => select(c.a)}
              className="flex w-full items-center justify-between rounded-lg bg-ink-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-600 hover:bg-ink-100 dark:bg-ink-800 dark:text-ink-200"
            >
              <span>
                {project.design.furniture.find((f) => f.id === c.a)?.name} ↔ {project.design.furniture.find((f) => f.id === c.b)?.name}
              </span>
              <span className="text-brand-600 dark:text-brand-300">اختار</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
