import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { useMemo } from 'react'
import { analyze } from '../lib/analysis'
import { fmtArea, fmtLen } from '../lib/geometry'
import { t } from '../lib/i18n'
import { Field, NumberInput } from '../components/ui'
import { useEditor } from '../store/editor'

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
