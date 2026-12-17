import { Check, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, Button } from '../components/ui'
import { analyze } from '../lib/analysis'
import { buildSuggestions } from '../lib/assistant'
import { useEditor } from '../store/editor'

export function AssistantPanel() {
  const project = useEditor((s) => s.project)!
  const patchDesign = useEditor((s) => s.patchDesign)
  const [skipped, setSkipped] = useState<string[]>([])
  const [applied, setApplied] = useState<string | null>(null)

  const result = useMemo(() => analyze(project), [project])
  const list = useMemo(
    () => buildSuggestions(project, result).filter((s) => !skipped.includes(s.id)),
    [project, result, skipped],
  )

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
