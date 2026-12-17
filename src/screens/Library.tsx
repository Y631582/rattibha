import clsx from 'clsx'
import { BookmarkPlus, Camera, Check, Pencil, Plus, Ruler, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ColorRow, EmptyState, Field, Input, Modal, NumberInput, Select } from '../components/ui'
import { FurniturePreview } from '../components/FurniturePreview'
import { IsoThumb } from '../components/IsoThumb'
import { CATALOG, CATALOG_BY_ID, CATEGORY_LABEL, CATEGORY_ORDER, ROLE_COLORS } from '../lib/catalog'
import { db } from '../lib/db'
import { fmtLen, uid } from '../lib/geometry'
import { shrinkPhoto } from '../lib/scan'
import type { MaterialKind } from '../lib/types'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { FurnitureCategory, PersonalFurniture, Project } from '../lib/types'
import type { CatalogItem } from '../lib/catalog'

function Piece({ item, size = 64 }: { item: CatalogItem; size?: number }) {
  return (
    <div className="flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#F5F1E8] to-[#E9E2D3] dark:from-ink-700 dark:to-ink-800" style={{ width: size, height: size }}>
      <IsoThumb item={{ catalogId: item.id, color: item.color, size: item.size }} size={size - 10} />
    </div>
  )
}

export function Library() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [tab, setTab] = useState<'catalog' | 'personal'>('catalog')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<FurnitureCategory | 'all'>('all')
  const [projects, setProjects] = useState<Project[]>([])
  const [personal, setPersonal] = useState<PersonalFurniture[]>([])
  const [target, setTarget] = useState<CatalogItem | null>(null)
  const [preview, setPreview] = useState<CatalogItem | null>(null)
  const [pcat, setPcat] = useState<FurnitureCategory | 'all'>('all')
  const [projectId, setProjectId] = useState('')
  const [savedFlash, setSavedFlash] = useState<string | null>(null)
  const [custom, setCustom] = useState<PersonalFurniture | null>(null)

  const blankCustom = (baseId = 'wardrobe'): PersonalFurniture => {
    const base = CATALOG_BY_ID[baseId] ?? CATALOG[0]
    return {
      id: '', userId: user?.id ?? '', name: base.name, category: base.category, baseId,
      size: { ...base.size }, color: base.color, material: base.material, note: '', createdAt: Date.now(),
    }
  }

  const saveCustom = async () => {
    if (!user || !custom || !custom.name.trim()) return
    const record = { ...custom, name: custom.name.trim() }
    if (record.id) await db.personalFurniture.put(record)
    else await db.personalFurniture.add({ ...record, id: uid('pf') })
    setCustom(null)
    setTab('personal')
    await load()
  }

  const load = useCallback(async () => {
    if (!user) return
    const ps = await db.projects.where('userId').equals(user.id).toArray()
    ps.sort((a, b) => b.updatedAt - a.updatedAt)
    setProjects(ps)
    setProjectId((cur) => cur || ps[0]?.id || '')
    setPersonal((await db.personalFurniture.where('userId').equals(user.id).toArray()).sort((a, b) => b.createdAt - a.createdAt))
  }, [user])

  useEffect(() => { void load() }, [load])

  const list = useMemo(() => CATALOG.filter((c) => {
    const okCat = cat === 'all' || c.category === cat
    const okQ = !q.trim() || c.name.includes(q.trim()) || CATEGORY_LABEL[c.category].includes(q.trim())
    return okCat && okQ
  }), [q, cat])

  const addToProject = async () => {
    if (!target || !projectId) return
    const p = await db.projects.get(projectId)
    if (!p) return
    const instance = {
      id: uid('fur'),
      catalogId: target.id,
      name: target.name,
      category: target.category,
      position: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      size: { ...target.size },
      color: target.color,
      material: target.material,
      locked: false,
      hidden: false,
    }
    await db.projects.put({ ...p, design: { ...p.design, furniture: [...p.design.furniture, instance] }, updatedAt: Date.now() })
    setTarget(null)
    navigate(`/app/p/${p.id}`)
  }

  const savePersonal = async (item: CatalogItem) => {
    if (!user) return
    const pf: PersonalFurniture = {
      id: uid('pf'),
      userId: user.id,
      name: item.name,
      category: item.category,
      baseId: item.id,
      size: { ...item.size },
      color: item.color,
      material: item.material,
      note: '',
      createdAt: Date.now(),
    }
    await db.personalFurniture.add(pf)
    setSavedFlash(item.id)
    setTimeout(() => setSavedFlash(null), 1600)
    await load()
  }

  const addPersonalToProject = async (pf: PersonalFurniture) => {
    if (!projectId) return
    const p = await db.projects.get(projectId)
    if (!p) return
    const instance = {
      id: uid('fur'), catalogId: pf.baseId, personalId: pf.id, name: pf.name, category: pf.category,
      position: { x: 0, y: 0, z: 0 }, rotationY: 0, size: { ...pf.size },
      color: pf.color, material: pf.material, locked: false, hidden: false,
    }
    await db.projects.put({ ...p, design: { ...p.design, furniture: [...p.design.furniture, instance] }, updatedAt: Date.now() })
    navigate(`/app/p/${p.id}`)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{t('library.title')}</h1>
          <p className="mt-1 max-w-xl text-[13.5px] text-ink-400 dark:text-ink-300">{t('library.sub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold text-ink-400">المشروع:</span>
          <Select value={projectId} onChange={setProjectId} className="w-44">
            {projects.length === 0 && <option value="">{t('library.noProject')}</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-ink-100 p-1 dark:bg-ink-800">
          {(['catalog', 'personal'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={clsx('rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition', tab === k ? 'bg-white text-ink-800 shadow-sm dark:bg-ink-700 dark:text-ink-50' : 'text-ink-500 dark:text-ink-300')}
            >
              {k === 'catalog' ? t('library.catalog') : `${t('library.personal')} (${personal.length})`}
            </button>
          ))}
        </div>
        {tab === 'personal' && (
          <Button size="sm" className="ms-auto" onClick={() => setCustom(blankCustom())}>
            <Plus size={14} /> قطعة بمقاساتك
          </Button>
        )}
        {tab === 'catalog' && (
          <div className="relative ms-auto w-full sm:w-56">
            <Search size={15} className="pointer-events-none absolute inset-y-0 start-2.5 my-auto text-ink-300" />
            <Input className="h-9 ps-8 text-[13px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('library.searchPh')} />
          </div>
        )}
      </div>

      {tab === 'catalog' && (
        <>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 scroll-thin">
            <button onClick={() => setCat('all')} className={clsx('shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold', cat === 'all' ? 'bg-brand-600 text-white' : 'bg-white text-ink-500 border border-ink-200 dark:bg-ink-800 dark:border-ink-700 dark:text-ink-300')}>الكل</button>
            {CATEGORY_ORDER.map((c) => (
              <button key={c} onClick={() => setCat(c)} className={clsx('shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold', cat === c ? 'bg-brand-600 text-white' : 'bg-white text-ink-500 border border-ink-200 dark:bg-ink-800 dark:border-ink-700 dark:text-ink-300')}>
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((item) => (
              <Card key={item.id} className="flex cursor-pointer items-center gap-3 p-3 transition hover:shadow-lift" onClick={() => setPreview(item)}>
                <Piece item={item} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{item.name}</p>
                  <p className="num mt-0.5 text-[11px] text-ink-400">
                    {fmtLen(item.size.width)} × {fmtLen(item.size.depth)} × {fmtLen(item.size.height)}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-ink-400">{CATEGORY_LABEL[item.category]}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <Button size="sm" onClick={(e) => { e.stopPropagation(); setTarget(item); setTab('catalog') }} disabled={!projectId}><Plus size={13} /></Button>
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); void savePersonal(item) }} title={t('library.savePersonal')}>
                    {savedFlash === item.id ? <Check size={13} className="text-emerald-600" /> : <BookmarkPlus size={13} />}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'personal' && (
        <div className="mt-4">
          {personal.length > 0 && (
            <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 scroll-thin">
              <button onClick={() => setPcat('all')} className={clsx('shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold', pcat === 'all' ? 'bg-brand-600 text-white' : 'bg-white text-ink-500 border border-ink-200 dark:bg-ink-800 dark:border-ink-700 dark:text-ink-300')}>الكل</button>
              {CATEGORY_ORDER.filter((c) => personal.some((pf) => pf.category === c)).map((c) => (
                <button key={c} onClick={() => setPcat(c)} className={clsx('shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold', pcat === c ? 'bg-brand-600 text-white' : 'bg-white text-ink-500 border border-ink-200 dark:bg-ink-800 dark:border-ink-700 dark:text-ink-300')}>
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
          )}
          {personal.length === 0 ? (
            <EmptyState
              icon={<BookmarkPlus size={22} />}
              title={t('library.emptyPersonal')}
              body="من المكتبة العامة، دوس على العلامة جنب أي قطعة عشان تحفظها هنا بمقاسها ولونها."
              action={<Button variant="secondary" onClick={() => setTab('catalog')}>روح للمكتبة العامة</Button>}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {personal.filter((pf) => pcat === 'all' || pf.category === pcat).map((pf) => {
                const base = CATALOG_BY_ID[pf.baseId]
                return (
                  <Card key={pf.id} className="flex items-center gap-3 p-3">
                    {pf.photo
                      ? <img src={pf.photo} alt={pf.name} className="h-14 w-14 rounded-xl object-cover" />
                      : base ? <Piece item={{ ...base, color: pf.color, size: pf.size }} /> : <div className="h-14 w-14 rounded-xl bg-ink-100" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{pf.name}</p>
                      <p className="num mt-0.5 text-[11px] text-ink-400">{fmtLen(pf.size.width)} × {fmtLen(pf.size.depth)} × {fmtLen(pf.size.height)}</p>
                      <Badge tone="neutral">{CATEGORY_LABEL[pf.category]}</Badge>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Button size="sm" onClick={() => void addPersonalToProject(pf)} disabled={!projectId}><Plus size={13} /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setCustom(pf)} title="عدّل المقاس"><Pencil size={13} /></Button>
                      <Button size="sm" variant="ghost" onClick={async () => { await db.personalFurniture.delete(pf.id); await load() }}><Trash2 size={13} /></Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      <FurniturePreview
        item={preview}
        open={!!preview}
        onClose={() => setPreview(null)}
        canAdd={!!projectId}
        onAdd={(it) => { setPreview(null); setTarget(it) }}
        onSave={(it) => { void savePersonal(it); setPreview(null) }}
      />

      <Modal
        open={!!custom}
        onClose={() => setCustom(null)}
        title={custom?.id ? 'عدّل القطعة' : 'قطعة أثاث بمقاساتك'}
        wide
        footer={<><Button variant="ghost" onClick={() => setCustom(null)}>{t('common.cancel')}</Button><Button onClick={() => void saveCustom()}>{t('common.save')}</Button></>}
      >
        {custom && (
          <div className="space-y-3">
            <p className="text-[12px] leading-relaxed text-ink-500 dark:text-ink-300">
              اختار الشكل الأساسي، وحدّد المقاس الحقيقي بالسنتيمتر. القطعة بتتحفظ في مكتبتك وتفضل متاحة في أي مشروع.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="الشكل الأساسي">
                <Select
                  value={custom.baseId}
                  onChange={(v) => {
                    const base = CATALOG_BY_ID[v]
                    setCustom({ ...custom, baseId: v, name: custom.name || base.name, category: base.category, size: { ...base.size }, color: base.color, material: base.material })
                  }}
                >
                  {CATALOG.map((c) => <option key={c.id} value={c.id}>{c.name} — {CATEGORY_LABEL[c.category]}</option>)}
                </Select>
              </Field>
              <Field label="اسم القطعة">
                <Input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="العرض"><NumberInput value={Math.round(custom.size.width * 100)} step={5} min={10} suffix="سم"
                onChange={(v) => setCustom({ ...custom, size: { ...custom.size, width: Math.max(0.1, v / 100) } })} /></Field>
              <Field label="العمق"><NumberInput value={Math.round(custom.size.depth * 100)} step={5} min={10} suffix="سم"
                onChange={(v) => setCustom({ ...custom, size: { ...custom.size, depth: Math.max(0.1, v / 100) } })} /></Field>
              <Field label="الارتفاع"><NumberInput value={Math.round(custom.size.height * 100)} step={5} min={5} suffix="سم"
                onChange={(v) => setCustom({ ...custom, size: { ...custom.size, height: Math.max(0.05, v / 100) } })} /></Field>
            </div>
            <Field label="اللون">
              <ColorRow value={custom.color} colors={['#C9BFB2', '#EFE9DE', '#B7A28A', '#8A5A38', '#7C8794', '#3C4652', '#4C7A4A', '#B99E80', '#EFE6D2', '#22262B']}
                onChange={(c) => setCustom({ ...custom, color: c })} />
            </Field>
            <Field label="الخامة">
              <Select value={custom.material} onChange={(v) => setCustom({ ...custom, material: v as MaterialKind })}>
                {[['fabric', 'قماش'], ['wood', 'خشب'], ['metal', 'معدن'], ['glass', 'زجاج'], ['stone', 'حجر'], ['rattan', 'قش'], ['paint', 'دهان']].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </Field>
            <div className="rounded-xl border border-dashed border-ink-300 p-2.5 dark:border-ink-700">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-bold text-ink-700 dark:text-ink-100">صورة القطعة الحقيقية</p>
                {custom.photo && (
                  <button type="button" className="text-[11px] font-bold text-red-600" onClick={() => setCustom({ ...custom, photo: undefined })}>شيلها</button>
                )}
              </div>
              {custom.photo ? (
                <img src={custom.photo} alt={custom.name} className="mt-2 h-32 w-full rounded-lg object-cover" />
              ) : (
                <p className="mt-1 text-[11px] leading-relaxed text-ink-400">
                  صوّر القطعة اللي عندك عشان تفضل معروفة في مكتبتك. الصورة للتعريف بس — المقاسات اللي بتكتبها فوق هي اللي بتتحسب.
                </p>
              )}
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-ink-200 px-2 py-1.5 text-[11.5px] font-bold text-ink-600 dark:border-ink-700 dark:text-ink-200">
                <Camera size={13} /> {custom.photo ? 'بدّل الصورة' : 'صوّر القطعة أو اختار صورة'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.currentTarget.value = ''
                    if (!file) return
                    const img = await new Promise<HTMLImageElement | null>((res) => {
                      const el = new Image()
                      const url = URL.createObjectURL(file)
                      el.onload = () => { URL.revokeObjectURL(url); res(el) }
                      el.onerror = () => { URL.revokeObjectURL(url); res(null) }
                      el.src = url
                    })
                    if (!img) return
                    const small = shrinkPhoto(img, 700, 0.7)
                    setCustom((cur) => (cur ? { ...cur, photo: small, photoInReport: true } : cur))
                  }}
                />
              </label>
              <label className="mt-2 flex items-center gap-2 text-[11.5px] text-ink-600 dark:text-ink-300">
                <input
                  type="checkbox"
                  checked={custom.photoInReport !== false}
                  onChange={(e) => setCustom({ ...custom, photoInReport: e.target.checked })}
                  disabled={!custom.photo}
                />
                تظهر في ملحق الصور في تقرير PDF
              </label>
            </div>
            <Field label="ملاحظة (اختياري)">
              <Input value={custom.note} onChange={(e) => setCustom({ ...custom, note: e.target.value })} placeholder="مثال: الدولاب اللي عندي في الأوضة" />
            </Field>
            <p className="flex items-center gap-1.5 text-[11px] text-ink-400"><Ruler size={12} /> المقاس ده هو اللي هيستخدم في حساب المساحات والتداخل.</p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? `${t('library.addToProject')}: ${target.name}` : ''}
        footer={<><Button variant="ghost" onClick={() => setTarget(null)}>{t('common.cancel')}</Button><Button onClick={() => void addToProject()} disabled={!projectId}>{t('common.add')}</Button></>}
      >
        <p className="mb-3 text-[12.5px] text-ink-500 dark:text-ink-300">القطعة هتتضاف في نص الأوضة، وتقدر تحركها وتظبط مقاسها من المحرر.</p>
        <Select value={projectId} onChange={setProjectId}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        {projects.length === 0 && (
          <p className="mt-3 text-[12.5px] text-ink-400">
            مفيش مشاريع. <Link to="/app/new" className="font-bold text-brand-700 dark:text-brand-300">اعمل مشروع</Link> الأول.
          </p>
        )}
      </Modal>
    </div>
  )
}
