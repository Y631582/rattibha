import clsx from 'clsx'
import { BookmarkPlus, Check, Plus, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Input, Modal, Select } from '../components/ui'
import { CATALOG, CATALOG_BY_ID, CATEGORY_LABEL, CATEGORY_ORDER, ROLE_COLORS } from '../lib/catalog'
import { db } from '../lib/db'
import { fmtLen, uid } from '../lib/geometry'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { FurnitureCategory, PersonalFurniture, Project } from '../lib/types'
import type { CatalogItem } from '../lib/catalog'

function Swatch({ item, size = 56 }: { item: CatalogItem; size?: number }) {
  const w = item.size.width
  const d = item.size.depth
  const scale = (size - 12) / Math.max(w, d)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect x="0" y="0" width={size} height={size} rx="10" fill="#F5F1E9" />
      <rect
        x={(size - w * scale) / 2}
        y={(size - d * scale) / 2}
        width={w * scale}
        height={d * scale}
        rx="3"
        fill={item.color}
        stroke={ROLE_COLORS.wood}
        strokeOpacity="0.35"
        strokeWidth="1"
      />
    </svg>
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
  const [projectId, setProjectId] = useState('')
  const [savedFlash, setSavedFlash] = useState<string | null>(null)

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
      id: uid('fur'), catalogId: pf.baseId, name: pf.name, category: pf.category,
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
              <Card key={item.id} className="flex items-center gap-3 p-3">
                <Swatch item={item} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{item.name}</p>
                  <p className="num mt-0.5 text-[11px] text-ink-400">
                    {fmtLen(item.size.width)} × {fmtLen(item.size.depth)} × {fmtLen(item.size.height)}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-ink-400">{CATEGORY_LABEL[item.category]}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <Button size="sm" onClick={() => { setTarget(item); setTab('catalog') }} disabled={!projectId}><Plus size={13} /></Button>
                  <Button size="sm" variant="ghost" onClick={() => void savePersonal(item)} title={t('library.savePersonal')}>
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
          {personal.length === 0 ? (
            <EmptyState
              icon={<BookmarkPlus size={22} />}
              title={t('library.emptyPersonal')}
              body="من المكتبة العامة، دوس على العلامة جنب أي قطعة عشان تحفظها هنا بمقاسها ولونها."
              action={<Button variant="secondary" onClick={() => setTab('catalog')}>روح للمكتبة العامة</Button>}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {personal.map((pf) => {
                const base = CATALOG_BY_ID[pf.baseId]
                return (
                  <Card key={pf.id} className="flex items-center gap-3 p-3">
                    {base ? <Swatch item={{ ...base, color: pf.color }} /> : <div className="h-14 w-14 rounded-xl bg-ink-100" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{pf.name}</p>
                      <p className="num mt-0.5 text-[11px] text-ink-400">{fmtLen(pf.size.width)} × {fmtLen(pf.size.depth)} × {fmtLen(pf.size.height)}</p>
                      <Badge tone="neutral">{CATEGORY_LABEL[pf.category]}</Badge>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Button size="sm" onClick={() => void addPersonalToProject(pf)} disabled={!projectId}><Plus size={13} /></Button>
                      <Button size="sm" variant="ghost" onClick={async () => { await db.personalFurniture.delete(pf.id); await load() }}><Trash2 size={13} /></Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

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
