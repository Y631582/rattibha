import { Copy, Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react'
import { analyze } from '../lib/analysis'
import { roomPolygon, wallsOf } from '../lib/geometry'
import { CATALOG_BY_ID } from '../lib/catalog'
import type { MaterialKind } from '../lib/types'
import { useEditor } from '../store/editor'
import { Button, ColorRow, Field, NumberInput, Select } from '../components/ui'

const COLORS = ['#C9BFB2', '#EFE9DE', '#B7A28A', '#8A5A38', '#7C8794', '#3C4652', '#4C7A4A', '#B99E80', '#EFE6D2', '#22262B']

const MATERIALS: { value: MaterialKind; label: string }[] = [
  { value: 'fabric', label: 'قماش' },
  { value: 'wood', label: 'خشب' },
  { value: 'metal', label: 'معدن' },
  { value: 'glass', label: 'زجاج' },
  { value: 'stone', label: 'حجر / رخام' },
  { value: 'rattan', label: 'قش / خيزران' },
  { value: 'paint', label: 'دهان' },
  { value: 'marble', label: 'رخام' },
  { value: 'concrete', label: 'خرسانة' },
  { value: 'velvet', label: 'قطيفة' },
]

export function PropertiesPanel() {
  const project = useEditor((s) => s.project)!
  const selectedId = useEditor((s) => s.selectedId)
  const update = useEditor((s) => s.updateFurniture)
  const remove = useEditor((s) => s.removeFurniture)
  const duplicate = useEditor((s) => s.duplicateFurniture)
  const beginChange = useEditor((s) => s.beginChange)
  const setMount = useEditor((s) => s.setMount)
  const slideOnWall = useEditor((s) => s.slideOnWall)

  const item = project.design.furniture.find((f) => f.id === selectedId)

  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400 dark:bg-ink-700">
          <Eye size={20} />
        </div>
        <p className="text-[13px] font-semibold text-ink-500 dark:text-ink-300">اختار قطعة أثاث من الأوضة</p>
        <p className="text-[12px] leading-relaxed text-ink-400">
          دوس على أي قطعة عشان تعدّل مقاسها ولونها، أو ضيف قطعة جديدة من تاب «أثاث».
        </p>
      </div>
    )
  }

  const cat = CATALOG_BY_ID[item.catalogId]
  const gap = analyze(project).wallGaps[item.id] ?? 0
  const setSize = (patch: Partial<typeof item.size>) => { beginChange(); update(item.id, { size: { ...item.size, ...patch } }) }
  const setPos = (patch: Partial<typeof item.position>) => { beginChange(); update(item.id, { position: { ...item.position, ...patch } }) }

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Field label="الاسم">
            <input
              value={item.name}
              onChange={(e) => update(item.id, { name: e.target.value })}
              className="h-9 w-full rounded-lg border border-ink-200 bg-white px-2 text-[13px] font-semibold text-ink-800 focus:border-brand-400 focus:outline-none dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100"
            />
          </Field>
        </div>
        <div className="flex gap-1 pt-5">
          <button
            onClick={() => update(item.id, { locked: !item.locked })}
            title={item.locked ? 'افتح القفل' : 'اقفل'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${item.locked ? 'border-brand-400 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 text-ink-400 dark:border-ink-600'}`}
          >
            {item.locked ? <Lock size={15} /> : <Unlock size={15} />}
          </button>
          <button
            onClick={() => update(item.id, { hidden: !item.hidden })}
            title={item.hidden ? 'أظهر' : 'خفي'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${item.hidden ? 'border-brand-400 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 text-ink-400 dark:border-ink-600'}`}
          >
            {item.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-400">
        <span>{cat ? `${cat.name} · ${cat.size.width}×${cat.size.depth} م (أساسي)` : item.catalogId}</span>
        <span className="rounded-full bg-ink-100 px-2 py-0.5 font-semibold text-ink-500 dark:bg-ink-700 dark:text-ink-200">
          أقرب حيطة: {Math.round(gap * 100)} سم
        </span>
        {cat?.drawers && (
          <span className="rounded-full bg-brass-50 px-2 py-0.5 font-semibold text-brass-700 dark:bg-brass-900/30 dark:text-brass-200">
            محتاج مساحة أدراج قدامه
          </span>
        )}
      </div>

      <div>
        <p className="mb-1.5 text-[12px] font-bold text-ink-600 dark:text-ink-200">المقاس (سم)</p>
        <div className="grid grid-cols-3 gap-2">
          <Field label="عرض"><NumberInput value={item.size.width * 100} onChange={(v) => setSize({ width: Math.max(10, v) / 100 })} step={5} suffix="سم" /></Field>
          <Field label="عمق"><NumberInput value={item.size.depth * 100} onChange={(v) => setSize({ depth: Math.max(10, v) / 100 })} step={5} suffix="سم" /></Field>
          <Field label="ارتفاع"><NumberInput value={item.size.height * 100} onChange={(v) => setSize({ height: Math.max(5, v) / 100 })} step={5} suffix="سم" /></Field>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[12px] font-bold text-ink-600 dark:text-ink-200">الموضع (سم)</p>
        <div className="grid grid-cols-3 gap-2">
          <Field label="X"><NumberInput value={item.position.x * 100} onChange={(v) => setPos({ x: v / 100 })} step={5} suffix="سم" /></Field>
          <Field label="Z"><NumberInput value={item.position.z * 100} onChange={(v) => setPos({ z: v / 100 })} step={5} suffix="سم" /></Field>
          <Field label="دوران"><NumberInput value={Math.round((item.rotationY * 180) / Math.PI)} onChange={(v) => { beginChange(); update(item.id, { rotationY: (v * Math.PI) / 180 }) }} step={15} suffix="°" /></Field>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[12px] font-bold text-ink-600 dark:text-ink-200">المكان</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => { beginChange(); setMount(item.id, 'floor') }}
            className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-bold transition ${item.mount !== 'wall' ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 text-ink-500 dark:border-ink-700 dark:text-ink-300'}`}
          >
            على الأرض
          </button>
          <button
            onClick={() => { beginChange(); setMount(item.id, 'wall') }}
            className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-bold transition ${item.mount === 'wall' ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 text-ink-500 dark:border-ink-700 dark:text-ink-300'}`}
          >
            على الحيطة
          </button>
        </div>
        {item.mount === 'wall' && (() => {
          const walls = wallsOf(roomPolygon(project.room))
          const wall = walls[item.wallIndex ?? 0] ?? walls[0]
          const along = wall ? (item.position.x - wall.a.x) * wall.dir.x + (item.position.z - wall.a.z) * wall.dir.z : 0
          const max = wall ? Math.max(item.size.width / 2, wall.length - item.size.width / 2) : 4
          return (
            <div className="mt-2 space-y-2">
              <Field label={`بعده عن أول الحيطة (${(wall?.length ?? 0).toFixed(2)} م)`}>
                <input
                  type="range"
                  min={Math.round((item.size.width / 2) * 100)}
                  max={Math.round(max * 100)}
                  step={5}
                  value={Math.round(along * 100)}
                  onChange={(e) => slideOnWall(item.id, Number(e.target.value) / 100, item.position.y)}
                  className="w-full accent-brand-600"
                  data-wall-slide="1"
                />
              </Field>
              <Field label="ارتفاعه عن الأرض">
                <NumberInput
                  value={Math.round(item.position.y * 100)}
                  step={5}
                  min={0}
                  max={260}
                  suffix="سم"
                  onChange={(v) => slideOnWall(item.id, along, v / 100)}
                />
              </Field>
              <p className="text-[10.5px] text-ink-400">القطعة مسنودة على الحيطة ومش واقفة في الأرض، فمش بتتحسب في مساحة المرور.</p>
            </div>
          )
        })()}
      </div>

      <div>
        <p className="mb-1.5 text-[12px] font-bold text-ink-600 dark:text-ink-200">اللون</p>
        <ColorRow value={item.color} colors={COLORS} onChange={(c) => { beginChange(); update(item.id, { color: c }) }} />
      </div>

      <Field label="الخامة">
        <Select value={item.material} onChange={(v) => { beginChange(); update(item.id, { material: v as MaterialKind }) }}>
          {MATERIALS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
      </Field>

      <div className="flex gap-2 pt-1">
        <Button variant="secondary" size="sm" className="flex-1" onClick={() => duplicate(item.id)}><Copy size={14} /> تكرار</Button>
        <Button variant="danger" size="sm" className="flex-1" onClick={() => remove(item.id)}><Trash2 size={14} /> حذف</Button>
      </div>
    </div>
  )
}
