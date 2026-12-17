import { Check, Sparkles, Wand2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, Button } from '../components/ui'
import { analyze } from '../lib/analysis'
import { buildSuggestions } from '../lib/assistant'
import { fmtLen } from '../lib/geometry'
import { optimiseLayout, type OptimiseResult } from '../lib/optimise'
import { useEditor } from '../store/editor'

export function AssistantPanel() {
  const project = useEditor((s) => s.project)!
  const patchDesign = useEditor((s) => s.patchDesign)
  const [skipped, setSkipped] = useState<string[]>([])
  const [applied, setApplied] = useState<string | null>(null)
  const [opt, setOpt] = useState<OptimiseResult | null>(null)
  const [busy, setBusy] = useState(false)

  const result = useMemo(() => analyze(project), [project])
  const list = useMemo(
    () => buildSuggestions(project, result).filter((s) => !skipped.includes(s.id)),
    [project, result, skipped],
  )

  const runOptimise = () => {
    setBusy(true)
    // let the button paint its busy state before the search runs
    setTimeout(() => {
      try {
        setOpt(optimiseLayout(project))
      } finally {
        setBusy(false)
      }
    }, 30)
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-700 dark:text-ink-100">
            <Sparkles size={14} /> المساعد
          </p>
          <Badge tone={list.length ? 'warn' : 'ok'}>{list.length ? `${list.length} اقتراح` : 'مفيش اقتراحات'}</Badge>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-400">
          كل اقتراح هنا مبني على مقاسات أوضتك والأثاث اللي انت دخّلته. الأرقام اللي تحت كل اقتراح هي اللي اتحسب عليها،
          ومفيش رقم منها مخترع. انت اللي بتقبل أو ترفض كل واحد لوحده.
        </p>
      </div>

      {/* automatic arrangement */}
      <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-700 dark:text-ink-100">
            <Wand2 size={14} /> ترتيب تلقائي
          </p>
          <Button size="sm" variant="secondary" onClick={runOptimise} disabled={busy}>
            {busy ? 'بيدوّر…' : 'رتّب الأوضة'}
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-400">
          بيدوّر على أروقعة أحسن للأثاث اللي عندك، وبيسجّل كل ترتيب بنفس محرّك القياسات اللي في تاب التحليل — يعني «أحسن»
          معناها مشاكل حقيقية أقل، مش رقم من عندنا.
        </p>

        {opt && (
          <div className="mt-2 rounded-lg border border-dashed border-ink-200 p-2.5 dark:border-ink-700">
            {opt.moves.length === 0 ? (
              <p className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">
                مش لاقي ترتيب أحسن من اللي انت عامله. سبت الأوضة زي ما هي.
              </p>
            ) : (
              <>
                <p className="text-[11.5px] font-bold text-ink-700 dark:text-ink-100">
                  الترتيب ده هيحرّك {opt.moves.length} قطعة، والمشاكل من {opt.before} لـ {opt.after}.
                </p>
                <ul className="mt-1 space-y-0.5">
                  {opt.moves.map((m) => (
                    <li key={m.id} className="num text-[10.5px] text-ink-400">
                      • «{m.name}» من ({fmtLen(m.from.x)}، {fmtLen(m.from.z)}) لـ ({fmtLen(m.to.x)}، {fmtLen(m.to.z)})
                    </li>
                  ))}
                </ul>
                <p className="num mt-1 text-[10.5px] text-ink-400">
                  أقرب مسافة للحركة: من {fmtLen(opt.minGapBefore)} لـ {fmtLen(opt.minGapAfter)}
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  <Button
                    size="sm"
                    disabled={opt.after > opt.before}
                    onClick={() => {
                      patchDesign({ furniture: opt.furniture })
                      setApplied('opt')
                      setOpt(null)
                    }}
                  >
                    <Check size={13} /> طبّق الترتيب
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setOpt(null)}>
                    <X size={13} /> إلغاء
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {list.length === 0 && (
        <div className="rounded-xl border border-dashed border-ink-200 p-4 text-center text-[12px] text-ink-400 dark:border-ink-700">
          مفيش حاجة محتاجة تتظبط دلوقتي. زوّد أثاث أو غيّر الأوضة، والاقتراحات هتظهر لوحدها.
        </div>
      )}

      {list.map((s) => (
        <div key={s.id} className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
          <p className="text-[12.5px] font-bold text-ink-800 dark:text-ink-50">{s.title}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500 dark:text-ink-300">{s.detail}</p>
          <ul className="mt-1.5 space-y-0.5">
            {s.facts.map((f) => (
              <li key={f} className="num text-[10.5px] text-ink-400">• {f}</li>
            ))}
          </ul>
          <div className="mt-2 flex items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => {
                patchDesign(s.apply())
                setApplied(s.id)
                setSkipped((cur) => [...cur, s.id])
              }}
            >
              <Check size={13} /> {s.action}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSkipped((cur) => [...cur, s.id])}>
              <X size={13} /> تجاهل
            </Button>
          </div>
        </div>
      ))}

      {applied && (
        <p className="rounded-lg bg-brand-50 px-2.5 py-1.5 text-[11px] font-bold text-brand-700 dark:bg-brand-900/30 dark:text-brand-200">
          اتطبّق. لو مش عاجبك، رجّع بـ «تراجع» في الهيدر.
        </p>
      )}

      {skipped.length > 0 && (
        <button
          type="button"
          onClick={() => { setSkipped([]); setApplied(null) }}
          className="text-[11px] font-bold text-ink-500 underline dark:text-ink-300"
        >
          رجّع الاقتراحات اللي تجاهلتها ({skipped.length})
        </button>
      )}
    </div>
  )
}
