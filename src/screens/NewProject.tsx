import clsx from 'clsx'
import { ArrowLeft, ArrowRight, Camera, Check, DoorOpen, RectangleHorizontal, Ruler, Square, Trash2, Waypoints } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FloorPlan } from '../components/FloorPlan'
import { Badge, Button, Card, Field, Input, NumberInput, Select } from '../components/ui'
import { db } from '../lib/db'
import { fmtArea, roomPolygon, uid, validateRoom, wallsOf } from '../lib/geometry'
import { t } from '../lib/i18n'
import { newProject } from '../lib/project'
import { useSession } from '../lib/session'
import type { Opening, RoomShape, RoomSpec } from '../lib/types'

const shapeOptions: { value: RoomShape; label: string; icon: typeof Square; hint: string }[] = [
  { value: 'rect', label: t('wizard.shapeRect'), icon: RectangleHorizontal, hint: 'أوضة بطول وعرض واحد' },
  { value: 'lshape', label: t('wizard.shapeL'), icon: Waypoints, hint: 'أوضة بقطع في الركن' },
  { value: 'polygon', label: t('wizard.shapePoly'), icon: Square, hint: 'أوضة بأكتر من 4 حوائط' },
]

const presets = [
  { label: t('wizard.presetBed'), width: 4, depth: 4.5, height: 2.8 },
  { label: t('wizard.presetLiving'), width: 5, depth: 6, height: 3 },
  { label: t('wizard.presetOffice'), width: 3, depth: 3.5, height: 2.7 },
]

export function NewProject() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [room, setRoom] = useState<RoomSpec>({
    ...JSON.parse(JSON.stringify({
      shape: 'rect', width: 4, depth: 4.5, height: 2.8,
      notch: { width: 1.4, depth: 1.4 },
      polygon: [
        { x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 2.6, z: 3 },
        { x: 2.6, z: 4.5 }, { x: 0, z: 4.5 },
      ],
      wallThickness: 0.12, openings: [],
    })) as RoomSpec,
  })
  const [nameError, setNameError] = useState('')
  const [saving, setSaving] = useState(false)

  const poly = useMemo(() => roomPolygon(room), [room])
  const walls = useMemo(() => wallsOf(poly), [poly])
  const issues = useMemo(() => validateRoom(room, poly), [room, poly])
  const errors = issues.filter((i) => i.level === 'error')

  const patch = (p: Partial<RoomSpec>) => setRoom((r) => ({ ...r, ...p }))

  const addOpening = (type: 'door' | 'window') => {
    // put the new opening on the wall with the fewest openings, so two defaults
    // never land on top of each other
    const countOn = (i: number) => room.openings.filter((o) => o.wallIndex === i).length
    const wallIndex = walls.reduce((best, w) => (countOn(w.index) < countOn(best) ? w.index : best), 0)
    const wall = walls[wallIndex]
    const width = type === 'door' ? 0.9 : 1.2
    const height = type === 'door' ? 2.1 : 1.3
    const sill = type === 'door' ? 0 : 0.9
    const offset = Math.max(0, Math.round((wall.length / 2 - width / 2) * 100) / 100)
    const o: Opening = { id: uid('opn'), wallIndex, type, offset, width, height, sill }
    patch({ openings: [...room.openings, o] })
  }

  const updateOpening = (id: string, p: Partial<Opening>) =>
    patch({ openings: room.openings.map((o) => (o.id === id ? { ...o, ...p } : o)) })

  const next = () => {
    if (step === 0 && !name.trim()) { setNameError(t('wizard.needName')); return }
    setNameError('')
    if (step === 2 && errors.length) return
    setStep((s) => Math.min(3, s + 1))
  }

  const create = async () => {
    if (!user || saving) return
    setSaving(true)
    try {
      const p = newProject(user.id, name, description, room)
      await db.projects.add(p)
      navigate(`/app/p/${p.id}`)
    } finally {
      setSaving(false)
    }
  }

  const steps = ['الاسم', 'الشكل', 'الأبعاد', 'الفتحات']

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{t('wizard.title')}</h1>
          <p className="mt-1 text-[13px] text-ink-400 dark:text-ink-300">{t('wizard.shapeHint')}</p>
        </div>
        <Badge tone="brand">{t('wizard.step')} {step + 1} {t('wizard.of')} 4</Badge>
      </div>

      <div className="mb-5 flex items-center gap-1.5">
        {steps.map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-1.5">
            <div className={clsx(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition',
              i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-brand-100 text-brand-800 ring-2 ring-brand-500 dark:bg-brand-900 dark:text-brand-100' : 'bg-ink-100 text-ink-400 dark:bg-ink-800 dark:text-ink-400',
            )}>
              {i < step ? <Check size={13} /> : i + 1}
            </div>
            <span className={clsx('hidden text-[11.5px] font-bold sm:block', i === step ? 'text-ink-800 dark:text-ink-100' : 'text-ink-400')}>{s}</span>
            {i < steps.length - 1 && <div className={clsx('h-px flex-1', i < step ? 'bg-brand-400' : 'bg-ink-200 dark:bg-ink-700')} />}
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <Card className="p-5 sm:p-6">
          {step === 0 && (
            <div className="space-y-5">
              <Field label={t('wizard.name')} error={nameError}>
                <Input value={name} onChange={(e) => { setName(e.target.value); setNameError('') }} placeholder={t('wizard.namePh')} autoFocus />
              </Field>
              <Field label={`${t('wizard.desc')} (${t('common.optional')})`}>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('wizard.descPh')} />
              </Field>
              <div>
                <p className="mb-2 text-[12.5px] font-bold text-ink-600 dark:text-ink-200">{t('wizard.presets')}</p>
                <div className="flex flex-wrap gap-2">
                  {presets.map((p) => (
                    <button
                      key={p.label}
                      onClick={() => patch({ width: p.width, depth: p.depth, height: p.height, shape: 'rect' })}
                      className="rounded-lg border border-ink-200 px-3 py-1.5 text-[12px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-ink-600 dark:text-ink-200"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="mb-1 text-[12.5px] font-bold text-ink-600 dark:text-ink-200">{t('wizard.shape')}</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {shapeOptions.map((o) => (
                  <button
                    key={o.value}
                    onClick={() => patch({ shape: o.value })}
                    className={clsx(
                      'flex flex-col items-start gap-2 rounded-xl border p-3 text-start transition',
                      room.shape === o.value
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-900/30'
                        : 'border-ink-200 hover:border-ink-300 dark:border-ink-700',
                    )}
                  >
                    <o.icon size={20} className={room.shape === o.value ? 'text-brand-600 dark:text-brand-300' : 'text-ink-400'} />
                    <span className="text-[13px] font-bold text-ink-800 dark:text-ink-100">{o.label}</span>
                    <span className="text-[11px] leading-snug text-ink-400">{o.hint}</span>
                  </button>
                ))}
              </div>
              {room.shape === 'polygon' && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                  {t('wizard.polyHint')}
                </p>
              )}

              <button
                onClick={() => navigate('/app/new/scan')}
                className="flex w-full items-center gap-3 rounded-xl border border-dashed border-brand-300 bg-brand-50/50 p-3 text-start transition hover:border-brand-400 dark:border-brand-700 dark:bg-brand-900/20"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white"><Camera size={17} /></span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-brand-800 dark:text-brand-100">امسح الأوضة بالصور</span>
                  <span className="block text-[11px] leading-snug text-ink-500 dark:text-ink-300">
                    نمشي على الحيوط حيطة حيطة، وتكتب طول كل واحدة. بدل ما تدخل الأبعاد بإيدك من غير ما تشوف الأوضة.
                  </span>
                </span>
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-[12.5px] font-bold text-ink-600 dark:text-ink-200">{t('wizard.dims')} (م)</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('wizard.length')}><NumberInput value={room.width} onChange={(v) => patch({ width: v })} step={0.05} min={1} max={20} suffix="م" /></Field>
                <Field label={t('wizard.width')}><NumberInput value={room.depth} onChange={(v) => patch({ depth: v })} step={0.05} min={1} max={20} suffix="م" /></Field>
                <Field label={t('wizard.height')}><NumberInput value={room.height} onChange={(v) => patch({ height: v })} step={0.05} min={1.8} max={6} suffix="م" /></Field>
                <Field label={t('wizard.wallThickness')}><NumberInput value={room.wallThickness} onChange={(v) => patch({ wallThickness: v })} step={0.01} min={0.05} max={0.5} suffix="م" /></Field>
              </div>
              {room.shape === 'lshape' && (
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-ink-50 p-3 dark:bg-ink-800/60">
                  <Field label={t('wizard.notchW')}><NumberInput value={room.notch.width} onChange={(v) => patch({ notch: { ...room.notch, width: v } })} step={0.05} min={0.2} max={room.width - 0.2} suffix="م" /></Field>
                  <Field label={t('wizard.notchD')}><NumberInput value={room.notch.depth} onChange={(v) => patch({ notch: { ...room.notch, depth: v } })} step={0.05} min={0.2} max={room.depth - 0.2} suffix="م" /></Field>
                </div>
              )}
              <div className="flex items-center justify-between rounded-xl bg-brand-50/60 px-3 py-2.5 dark:bg-brand-900/20">
                <span className="text-[12.5px] font-semibold text-brand-800 dark:text-brand-200">{t('wizard.area')}</span>
                <span className="num text-sm font-extrabold text-brand-800 dark:text-brand-100">{fmtArea(room.width * room.depth - (room.shape === 'lshape' ? room.notch.width * room.notch.depth : 0))}</span>
              </div>
              {errors.length > 0 && (
                <div className="space-y-1 rounded-xl bg-red-50 p-3 dark:bg-red-900/20">
                  <p className="text-[12px] font-bold text-red-700 dark:text-red-300">{t('wizard.fixFirst')}</p>
                  {errors.map((e) => <p key={e.message} className="text-[12px] text-red-600 dark:text-red-300">• {e.message}</p>)}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-bold text-ink-700 dark:text-ink-100">{t('wizard.openings')}</p>
                  <p className="text-[11.5px] text-ink-400">{t('wizard.openingsSub')}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => addOpening('door')}><DoorOpen size={14} /> {t('wizard.addDoor')}</Button>
                  <Button size="sm" variant="secondary" onClick={() => addOpening('window')}><RectangleHorizontal size={14} /> {t('wizard.addWindow')}</Button>
                </div>
              </div>

              {room.openings.length === 0 && <p className="rounded-xl border border-dashed border-ink-200 py-6 text-center text-[12.5px] text-ink-400 dark:border-ink-700">{t('wizard.noOpenings')}</p>}

              <div className="space-y-2.5">
                {room.openings.map((o) => {
                  const wall = walls[o.wallIndex]
                  return (
                    <div key={o.id} className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
                      <div className="mb-2 flex items-center justify-between">
                        <Badge tone={o.type === 'door' ? 'warn' : 'brand'}>{o.type === 'door' ? 'باب' : 'شباك'}</Badge>
                        <button onClick={() => patch({ openings: room.openings.filter((x) => x.id !== o.id) })} className="text-ink-300 hover:text-red-600">
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Field label={t('wizard.wall')}>
                          <Select value={String(o.wallIndex)} onChange={(v) => updateOpening(o.id, { wallIndex: Number(v), offset: 0 })}>
                            {walls.map((w) => <option key={w.index} value={w.index}>{t('editor.wallN')} {w.index + 1} · {w.length.toFixed(2)}م</option>)}
                          </Select>
                        </Field>
                        <Field label={t('wizard.offset')}>
                          <NumberInput value={o.offset} onChange={(v) => updateOpening(o.id, { offset: v })} step={0.05} min={0} max={Math.max(0, (wall?.length ?? 1) - o.width)} suffix="م" />
                        </Field>
                        <Field label={t('wizard.openingW')}>
                          <NumberInput value={o.width} onChange={(v) => updateOpening(o.id, { width: v })} step={0.05} min={0.4} suffix="م" />
                        </Field>
                        <Field label={t('wizard.openingH')}>
                          <NumberInput value={o.height} onChange={(v) => updateOpening(o.id, { height: v })} step={0.05} min={0.4} suffix="م" />
                        </Field>
                      </div>
                      {o.type === 'window' && (
                        <div className="mt-2 max-w-[50%]">
                          <Field label={t('wizard.sill')}>
                            <NumberInput value={o.sill} onChange={(v) => updateOpening(o.id, { sill: v })} step={0.05} min={0} max={room.height - o.height} suffix="م" />
                          </Field>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {errors.length > 0 && (
                <div className="space-y-1 rounded-xl bg-red-50 p-3 dark:bg-red-900/20">
                  {errors.map((e) => <p key={e.message} className="text-[12px] text-red-600 dark:text-red-300">• {e.message}</p>)}
                </div>
              )}
            </div>
          )}

          <div className="mt-7 flex items-center justify-between">
            <Button variant="ghost" onClick={() => (step === 0 ? navigate('/app') : setStep((s) => s - 1))}>
              <ArrowRight size={16} /> {step === 0 ? t('common.cancel') : t('common.back')}
            </Button>
            {step < 3
              ? <Button onClick={next} disabled={step === 2 && errors.length > 0}>{t('common.next')} <ArrowLeft size={16} /></Button>
              : <Button onClick={() => void create()} disabled={saving || errors.length > 0}>{saving ? t('common.loading') : t('wizard.create')} <Check size={16} /></Button>}
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="overflow-hidden">
            <div className="h-48 bg-gradient-to-b from-[#F4EFE5] to-[#E6DECD] p-3 dark:from-ink-700 dark:to-ink-800">
              <FloorPlan room={room} className="mx-auto h-full" fill="#FBF8F1" />
            </div>
            <div className="flex items-center justify-between border-t border-ink-100 px-3 py-2.5 text-[11.5px] font-semibold text-ink-500 dark:border-ink-700 dark:text-ink-300">
              <span className="inline-flex items-center gap-1"><Ruler size={13} /> {room.width} × {room.depth} م</span>
              <span className="num">{fmtArea(room.width * room.depth - (room.shape === 'lshape' ? room.notch.width * room.notch.depth : 0))}</span>
            </div>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11.5px] font-bold text-ink-500 dark:text-ink-300">{t('wizard.walls')}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {walls.map((w) => (
                <span key={w.index} className="num rounded-md bg-ink-100 px-2 py-1 text-[11px] font-semibold text-ink-600 dark:bg-ink-700 dark:text-ink-200">
                  {w.index + 1}: {w.length.toFixed(2)}م
                </span>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
