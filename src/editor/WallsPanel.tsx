import { DoorOpen, Plus, RectangleHorizontal, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Badge, Button, ColorRow, Field, NumberInput, Select } from '../components/ui'
import { polygonBounds, roomPolygon, uid, wallsOf } from '../lib/geometry'
import type { MaterialKind, Pt } from '../lib/types'
import { useEditor } from '../store/editor'

const WALL_COLORS = ['#EDE7DD', '#F7F5F0', '#DCD2BF', '#C9B79B', '#8FA3A0', '#7C8794', '#3C4652', '#B9A88F', '#A8B8A0', '#C9A6A0']
const FLOOR_COLORS = ['#C9B79B', '#B7A28A', '#DCD2BF', '#8A6A4F', '#9AA0A6', '#E7E3DA', '#6E7B72', '#A48F76']
const MATERIALS: { value: MaterialKind; label: string }[] = [
  { value: 'paint', label: 'دهان' },
  { value: 'wood', label: 'خشب' },
  { value: 'stone', label: 'حجر / رخام' },
  { value: 'fabric', label: 'قماش / ورق حائط' },
  { value: 'metal', label: 'معدن' },
  { value: 'glass', label: 'زجاج' },
  { value: 'rattan', label: 'خيزران' },
]

export function WallsPanel() {
  const project = useEditor((s) => s.project)!
  const roomSlope = project.room.ceiling?.slope ?? 0
  const selectedWall = useEditor((s) => s.selectedWall)
  const selectWall = useEditor((s) => s.selectWall)
  const setWallStyle = useEditor((s) => s.setWallStyle)
  const patchDesign = useEditor((s) => s.patchDesign)
  const setRoom = useEditor((s) => s.setRoom)
  const beginChange = useEditor((s) => s.beginChange)

  const poly = useMemo(() => roomPolygon(project.room), [project.room])
  const walls = useMemo(() => wallsOf(poly), [poly])
  const bounds = useMemo(() => polygonBounds(poly), [poly])
  const style = selectedWall != null ? project.design.wallStyles[String(selectedWall)] : undefined
  const corners = project.room.polygon ?? []

  // a polygon room is shaped corner by corner: every pair of corners is a wall
  const setCorner = (i: number, patch: Partial<Pt>) => {
    beginChange()
    setRoom({ ...project.room, polygon: corners.map((p, j) => (j === i ? { ...p, ...patch } : p)) })
  }

  const addCorner = () => {
    if (corners.length < 3) return
    beginChange()
    const a = corners[corners.length - 1]
    const b = corners[0]
    const mid = { x: +((a.x + b.x) / 2).toFixed(2), z: +((a.z + b.z) / 2).toFixed(2) }
    setRoom({ ...project.room, polygon: [...corners, mid] })
  }

  const removeCorner = (i: number) => {
    if (corners.length <= 3) return
    beginChange()
    setRoom({ ...project.room, polygon: corners.filter((_, j) => j !== i) })
  }

  const addOpening = (type: 'door' | 'window') => {
    if (selectedWall == null) return
    const wall = walls[selectedWall]
    const width = type === 'door' ? 0.9 : 1.2
    const height = type === 'door' ? 2.1 : 1.3
    beginChange()
    setRoom({
      ...project.room,
      openings: [...project.room.openings, {
        id: uid('opn'), wallIndex: selectedWall, type,
        offset: Math.max(0, wall.length / 2 - width / 2),
        width, height, sill: type === 'door' ? 0 : 0.9,
      }],
    })
  }

  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="mb-2 text-[12px] font-bold text-ink-600 dark:text-ink-200">الحوائط</p>
        <div className="flex flex-wrap gap-1.5">
          {walls.map((w) => (
            <button
              key={w.index}
              onClick={() => selectWall(w.index)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] font-bold transition ${selectedWall === w.index ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 text-ink-500 dark:border-ink-700 dark:text-ink-300'}`}
            >
              حيطة {w.index + 1} · {w.length.toFixed(2)}م
            </button>
          ))}
        </div>
      </div>

      {selectedWall != null && (
        <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">لون حيطة {selectedWall + 1}</p>
            <span className="h-5 w-5 rounded-full border border-ink-200" style={{ backgroundColor: style?.color ?? '#EDE7DD' }} />
          </div>
          <ColorRow value={style?.color ?? '#EDE7DD'} colors={WALL_COLORS} onChange={(c) => { beginChange(); setWallStyle(selectedWall, { color: c }) }} />
          <Field label="الخامة">
            <Select value={style?.material ?? 'paint'} onChange={(v) => { beginChange(); setWallStyle(selectedWall, { material: v as MaterialKind }) }}>
              {MATERIALS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Select>
          </Field>
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => addOpening('door')}><DoorOpen size={13} /> باب</Button>
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => addOpening('window')}><RectangleHorizontal size={13} /> شباك</Button>
          </div>
        </div>
      )}

      {project.room.openings.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[12px] font-bold text-ink-600 dark:text-ink-200">الفتحات</p>
          {project.room.openings.map((o) => (
            <div key={o.id} className="flex items-center justify-between rounded-lg bg-ink-50 px-2.5 py-1.5 dark:bg-ink-800/70">
              <span className="text-[11.5px] font-semibold text-ink-600 dark:text-ink-200">
                {o.type === 'door' ? 'باب' : 'شباك'} · حيطة {o.wallIndex + 1} · {Math.round(o.width * 100)}×{Math.round(o.height * 100)}
              </span>
              <button
                onClick={() => { beginChange(); setRoom({ ...project.room, openings: project.room.openings.filter((x) => x.id !== o.id) }) }}
                className="text-ink-300 hover:text-red-600"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">الأرضية</p>
        <ColorRow value={project.design.floor.color} colors={FLOOR_COLORS} onChange={(c) => { beginChange(); patchDesign({ floor: { ...project.design.floor, color: c } }) }} />
        <Field label="خامة الأرضية">
          <Select value={project.design.floor.material} onChange={(v) => { beginChange(); patchDesign({ floor: { ...project.design.floor, material: v as MaterialKind } }) }}>
            {MATERIALS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
        </Field>
      </div>

      <div className="space-y-2 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">أعمدة</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              beginChange()
              setRoom({
                ...project.room,
                columns: [...(project.room.columns ?? []), { id: uid('col'), x: 0, z: 0, width: 0.3, depth: 0.3, round: false }],
              })
            }}
          >
            ضيف عمود
          </Button>
        </div>
        {(project.room.columns ?? []).length === 0 && (
          <p className="text-[11px] leading-relaxed text-ink-400">مفيش أعمدة. لو في عمود في نص الأوضة، ضيفه هنا عشان يتحسب في المساحات والمرور.</p>
        )}
        <div className="space-y-2">
          {(project.room.columns ?? []).map((c, i) => (
            <div key={c.id} className="rounded-lg border border-ink-200 p-2 dark:border-ink-700">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">عمود {i + 1}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => { beginChange(); setRoom({ ...project.room, columns: (project.room.columns ?? []).map((x) => x.id === c.id ? { ...x, round: !x.round } : x) }) }}
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800"
                  >
                    {c.round ? 'دائري' : 'مربع'}
                  </button>
                  <button
                    onClick={() => { beginChange(); setRoom({ ...project.room, columns: (project.room.columns ?? []).filter((x) => x.id !== c.id) }) }}
                    className="text-ink-300 hover:text-red-600"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <Field label="الموضع X">
                  <NumberInput value={Math.round(c.x * 100)} step={5} suffix="سم" onChange={(v) => { setRoom({ ...project.room, columns: (project.room.columns ?? []).map((x) => x.id === c.id ? { ...x, x: v / 100 } : x) }) }} />
                </Field>
                <Field label="الموضع Z">
                  <NumberInput value={Math.round(c.z * 100)} step={5} suffix="سم" onChange={(v) => { setRoom({ ...project.room, columns: (project.room.columns ?? []).map((x) => x.id === c.id ? { ...x, z: v / 100 } : x) }) }} />
                </Field>
                <Field label="العرض">
                  <NumberInput value={Math.round(c.width * 100)} step={5} min={10} suffix="سم" onChange={(v) => { setRoom({ ...project.room, columns: (project.room.columns ?? []).map((x) => x.id === c.id ? { ...x, width: Math.max(0.1, v / 100) } : x) }) }} />
                </Field>
                <Field label="العمق">
                  <NumberInput value={Math.round(c.depth * 100)} step={5} min={10} suffix="سم" onChange={(v) => { setRoom({ ...project.room, columns: (project.room.columns ?? []).map((x) => x.id === c.id ? { ...x, depth: Math.max(0.1, v / 100) } : x) }) }} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">فجوات في الحيطة</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const wi = selectedWall ?? 0
              const wall = walls[wi]
              if (!wall) return
              const width = Math.min(0.9, Math.max(0.3, wall.length - 0.4))
              beginChange()
              setRoom({
                ...project.room,
                recesses: [...(project.room.recesses ?? []), {
                  id: uid('rec'), wallIndex: wi,
                  offset: Math.max(0, wall.length / 2 - width / 2),
                  width, depth: 0.25, sill: 0.4, height: 1.2,
                }],
              })
            }}
          >
            ضيف فجوة
          </Button>
        </div>
        {(project.room.recesses ?? []).length === 0 && (
          <p className="text-[11px] leading-relaxed text-ink-400">
            مفيش فجوات. الفجوة بتتعمل في الحيطة اللي مختارة دلوقتي، وبتفتح جوه الحيطة نفسها — مش بتغيّر شكل الأوضة ولا بتزحزح الأبواب والشبابيك.
          </p>
        )}
        <div className="space-y-2">
          {(project.room.recesses ?? []).map((r, i) => (
            <div key={r.id} className="rounded-lg border border-ink-200 p-2 dark:border-ink-700">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">فجوة {i + 1} · حيطة {r.wallIndex + 1}</span>
                <button
                  onClick={() => { beginChange(); setRoom({ ...project.room, recesses: (project.room.recesses ?? []).filter((x) => x.id !== r.id) }) }}
                  className="text-ink-300 hover:text-red-600"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <Field label="العرض">
                  <NumberInput value={Math.round(r.width * 100)} step={5} min={20} suffix="سم" onChange={(v) => { setRoom({ ...project.room, recesses: (project.room.recesses ?? []).map((x) => x.id === r.id ? { ...x, width: Math.max(0.2, v / 100) } : x) }) }} />
                </Field>
                <Field label="العمق">
                  <NumberInput value={Math.round(r.depth * 100)} step={5} min={5} suffix="سم" onChange={(v) => { setRoom({ ...project.room, recesses: (project.room.recesses ?? []).map((x) => x.id === r.id ? { ...x, depth: Math.max(0.05, v / 100) } : x) }) }} />
                </Field>
                <Field label="الارتفاع">
                  <NumberInput value={Math.round(r.height * 100)} step={5} min={10} suffix="سم" onChange={(v) => { setRoom({ ...project.room, recesses: (project.room.recesses ?? []).map((x) => x.id === r.id ? { ...x, height: Math.max(0.1, v / 100) } : x) }) }} />
                </Field>
                <Field label="ارتفاعها عن الأرض">
                  <NumberInput value={Math.round(r.sill * 100)} step={5} min={0} suffix="سم" onChange={(v) => { setRoom({ ...project.room, recesses: (project.room.recesses ?? []).map((x) => x.id === r.id ? { ...x, sill: Math.max(0, v / 100) } : x) }) }} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">الإضاءة</p>
          <button
            onClick={() => { beginChange(); patchDesign({ light: undefined }) }}
            className="text-[10.5px] font-bold text-brand-700 dark:text-brand-300"
          >
            القيم الافتراضية
          </button>
        </div>
        <Field label={`قوة النور: ${Math.round((project.design.light?.power ?? 1) * 100)}%`}>
          <input
            type="range" min={30} max={180} step={5}
            value={Math.round((project.design.light?.power ?? 1) * 100)}
            onChange={(e) => patchDesign({ light: { power: Number(e.target.value) / 100, warmth: project.design.light?.warmth ?? 0.55 } })}
            className="w-full accent-brand-600"
            data-light="power"
          />
        </Field>
        <Field label={`دفء النور: ${Math.round((project.design.light?.warmth ?? 0.55) * 100)}%`}>
          <input
            type="range" min={0} max={100} step={5}
            value={Math.round((project.design.light?.warmth ?? 0.55) * 100)}
            onChange={(e) => patchDesign({ light: { power: project.design.light?.power ?? 1, warmth: Number(e.target.value) / 100 } })}
            className="w-full accent-brand-600"
            data-light="warmth"
          />
        </Field>
        <p className="text-[11px] leading-relaxed text-ink-400">
          القوة بتغيّر شدة النور، والدفء بيودّي اللون من أبيض بارد لبرتقالي دافي. جرّب مع «ليل» في الهيدر عشان تشوف الفرق.
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
        <div className="flex items-center justify-between">
          <p className="text-[12.5px] font-bold text-ink-700 dark:text-ink-100">أبعاد الأوضة</p>
          <Badge tone="neutral">{project.room.width} × {project.room.depth} م</Badge>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="الطول"><NumberInput value={project.room.width} step={0.05} min={1} suffix="م" onChange={(v) => { beginChange(); setRoom({ ...project.room, width: Math.max(1, v) }) }} /></Field>
          <Field label="العرض"><NumberInput value={project.room.depth} step={0.05} min={1} suffix="م" onChange={(v) => { beginChange(); setRoom({ ...project.room, depth: Math.max(1, v) }) }} /></Field>
          <Field label="الارتفاع"><NumberInput value={project.room.height} step={0.05} min={1.8} suffix="م" onChange={(v) => { beginChange(); setRoom({ ...project.room, height: Math.max(1.8, v) }) }} /></Field>
        </div>
        {project.room.shape === 'polygon' && (
          <p className="text-[11px] leading-relaxed text-ink-400">
            الطول والعرض هنا للعرض بس، شكل الأوضة بيتحدد من الأركان تحت. المقاس الفعلي {Math.round((bounds.maxX - bounds.minX) * 100)} × {Math.round((bounds.maxZ - bounds.minZ) * 100)} سم.
          </p>
        )}
        <p className="text-[11px] leading-relaxed text-ink-400">لو صغّرت الأوضة، راجع الأثاث اللي برّه الحدود من تاب التحليل.</p>

        {project.room.shape === 'polygon' && (
          <div className="space-y-2 rounded-lg border border-dashed border-ink-200 p-2.5 dark:border-ink-700">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-bold text-ink-700 dark:text-ink-100">أركان الأوضة</p>
              <Button size="sm" variant="secondary" onClick={addCorner}><Plus size={13} /> ضيف ركن</Button>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-400">
              النقط بالسنتيمتر من الركن الأول، وكل نقطتين ورا بعض بينهم حيطة. الترتيب بيلف على الأوضة في اتجاه واحد.
            </p>
            {corners.map((p, i) => (
              <div key={i} className="flex items-end gap-1.5">
                <div className="flex-1">
                  <Field label={`ركن ${i + 1} · X`}>
                    <NumberInput value={Math.round(p.x * 100)} step={5} suffix="سم" onChange={(v) => setCorner(i, { x: v / 100 })} />
                  </Field>
                </div>
                <div className="flex-1">
                  <Field label="Z">
                    <NumberInput value={Math.round(p.z * 100)} step={5} suffix="سم" onChange={(v) => setCorner(i, { z: v / 100 })} />
                  </Field>
                </div>
                <button
                  onClick={() => removeCorner(i)}
                  disabled={corners.length <= 3}
                  className="mb-1 rounded-lg p-1.5 text-ink-300 transition hover:text-red-600 disabled:opacity-30"
                  title={corners.length <= 3 ? 'الأوضة لازم يكون فيها 3 أركان على الأقل' : 'شيل الركن'}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 rounded-lg border border-dashed border-ink-200 p-2.5 dark:border-ink-700">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-bold text-ink-700 dark:text-ink-100">سقف مايل</p>
            <Badge tone="neutral">{roomSlope > 0 ? `بينزل ${roomSlope} م` : 'مستوي'}</Badge>
          </div>
          <Field label="فرق الارتفاع"><NumberInput value={roomSlope} step={0.1} min={0} max={1.5} suffix="م" onChange={(v) => { beginChange(); setRoom({ ...project.room, ceiling: { slope: Math.max(0, Math.min(1.5, v)), axis: project.room.ceiling?.axis ?? 'z' } }) }} /></Field>
          <div className="grid grid-cols-2 gap-2">
            {([['z', 'بينزل ناحية العرض'], ['x', 'بينزل ناحية الطول']] as const).map(([axis, label]) => {
              const on = (project.room.ceiling?.axis ?? 'z') === axis
              return (
                <button
                  key={axis}
                  type="button"
                  onClick={() => { beginChange(); setRoom({ ...project.room, ceiling: { slope: roomSlope || 0.5, axis } }) }}
                  className={`rounded-lg border px-2 py-1.5 text-[12px] font-bold transition ${on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ink-200 text-ink-600 dark:border-ink-700 dark:text-ink-300'}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-400">صفر يعني سقف مستوي. القيمة هي الفرق بين أعلى حيطة وأوطى حيطة.</p>
        </div>
      </div>
    </div>
  )
}
