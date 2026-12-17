import clsx from 'clsx'
import { Eye, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CATALOG, CATALOG_BY_ID, CATEGORY_LABEL, CATEGORY_ORDER } from '../lib/catalog'
import type { FurnitureCategory } from '../lib/types'
import { useEditor } from '../store/editor'
import { Input } from '../components/ui'
import { FurniturePreview } from '../components/FurniturePreview'

export function AddPanel() {
  const add = useEditor((s) => s.addFurniture)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<FurnitureCategory | 'all'>('all')
  const [preview, setPreview] = useState<string | null>(null)
  const [recents, setRecents] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('rattibha.recents') || '[]') } catch { return [] }
  })

  const remember = (id: string) => {
    setRecents((cur) => {
      const next = [id, ...cur.filter((x) => x !== id)].slice(0, 6)
      localStorage.setItem('rattibha.recents', JSON.stringify(next))
      return next
    })
  }

  const list = useMemo(() => CATALOG.filter((c) => {
    const okCat = cat === 'all' || c.category === cat
    const okQ = !q.trim() || c.name.includes(q.trim()) || CATEGORY_LABEL[c.category].includes(q.trim())
    return okCat && okQ
  }), [q, cat])

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-ink-100 p-3 dark:border-ink-700">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute inset-y-0 start-2.5 my-auto text-ink-300" />
          <Input className="h-9 ps-8 text-[13px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على قطعة…" />
        </div>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 scroll-thin">
          <button
            onClick={() => setCat('all')}
            className={clsx('shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition', cat === 'all' ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500 dark:bg-ink-700 dark:text-ink-300')}
          >
            الكل
          </button>
          {CATEGORY_ORDER.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={clsx('shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition', cat === c ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500 dark:bg-ink-700 dark:text-ink-300')}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>

      {recents.length > 0 && !q && cat === 'all' && (
        <div className="border-b border-ink-100 px-3 py-2 dark:border-ink-700">
          <p className="mb-1.5 text-[10.5px] font-bold text-ink-400">آخر اللي استخدمته</p>
          <div className="flex flex-wrap gap-1.5">
            {recents.filter((id) => CATALOG_BY_ID[id]).map((id) => (
              <button
                key={id}
                onClick={() => { add(id); remember(id) }}
                className="rounded-full border border-ink-200 px-2.5 py-1 text-[11px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-ink-600 dark:text-ink-200"
              >
                {CATALOG_BY_ID[id].name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-3 scroll-thin">
        {list.map((c) => (
          <button
            key={c.id}
            data-testid={`cat-${c.id}`}
            onClick={() => { add(c.id); remember(c.id) }}
            className="group flex flex-col items-start gap-1 rounded-xl border border-ink-200 p-2.5 text-start transition hover:border-brand-300 hover:bg-brand-50/40 dark:border-ink-700 dark:hover:bg-brand-900/20"
          >
            <div className="flex w-full items-start justify-between">
              <span className="text-[12.5px] font-bold text-ink-800 dark:text-ink-100">{c.name}</span>
              <span className="flex items-center gap-0.5">
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`معاينة ${c.name}`}
                  onClick={(e) => { e.stopPropagation(); setPreview(c.id) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); setPreview(c.id) } }}
                  className="rounded p-0.5 text-ink-300 hover:text-brand-600"
                  title="شوفها 3D"
                >
                  <Eye size={13} />
                </span>
                <Plus size={14} className="text-ink-300 group-hover:text-brand-600" />
              </span>
            </div>
            <span className="num text-[10.5px] text-ink-400">
              {Math.round(c.size.width * 100)}×{Math.round(c.size.depth * 100)}×{Math.round(c.size.height * 100)} سم
            </span>
            <span className="h-1.5 w-8 rounded-full" style={{ backgroundColor: c.color }} />
          </button>
        ))}
        {list.length === 0 && <p className="col-span-2 py-8 text-center text-[12.5px] text-ink-400">مفيش قطع بالاسم ده.</p>}
      </div>

      <FurniturePreview
        item={preview ? CATALOG_BY_ID[preview] : null}
        open={!!preview}
        onClose={() => setPreview(null)}
        canAdd
        onAdd={(it) => { add(it.id); remember(it.id); setPreview(null) }}
      />
    </div>
  )
}
