import { Copy, Link2, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FloorPlan } from '../components/FloorPlan'
import { Badge, Button, Card, EmptyState, IconButton, Input, Modal } from '../components/ui'
import { db } from '../lib/db'
import { fmtArea, uid } from '../lib/geometry'
import { decodeShare, shareTokenFrom } from '../lib/share'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { Project } from '../lib/types'

function timeAgo(ts: number): string {
  const diff = Date.now() - ts
  const m = Math.round(diff / 60000)
  if (m < 1) return 'دلوقتي'
  if (m < 60) return `قبل ${m} دقيقة`
  const h = Math.round(m / 60)
  if (h < 24) return `قبل ${h} ساعة`
  const d = Math.round(h / 24)
  if (d === 1) return 'امبارح'
  if (d < 30) return `قبل ${d} يوم`
  return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })
}

export function Dashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [query, setQuery] = useState('')
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<Project | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleting, setDeleting] = useState<Project | null>(null)
  const [linkText, setLinkText] = useState('')
  const [linkState, setLinkState] = useState<'idle' | 'busy' | 'bad'>('idle')

  const load = useCallback(async () => {
    if (!user) return
    const list = await db.projects.where('userId').equals(user.id).toArray()
    list.sort((a, b) => b.updatedAt - a.updatedAt)
    setProjects(list)
  }, [user])

  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => {
    if (!projects) return null
    const q = query.trim()
    return q ? projects.filter((p) => p.name.includes(q) || p.description.includes(q)) : projects
  }, [projects, query])

  const totals = useMemo(() => {
    const list = projects ?? []
    return {
      projects: list.length,
      furniture: list.reduce((s, p) => s + p.design.furniture.length, 0),
      area: list.reduce((s, p) => s + p.room.width * p.room.depth, 0),
    }
  }, [projects])

  const duplicate = async (p: Project) => {
    const copy: Project = {
      ...(JSON.parse(JSON.stringify(p)) as Project),
      id: uid('prj'),
      name: `${p.name} (نسخة)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    await db.projects.add(copy)
    setMenuFor(null)
    await load()
  }

  const doRename = async () => {
    if (!renaming) return
    const name = renameValue.trim()
    if (!name) return
    await db.projects.update(renaming.id, { name, updatedAt: Date.now() })
    setRenaming(null)
    await load()
  }

  const doDelete = async () => {
    if (!deleting) return
    await db.projects.delete(deleting.id)
    await db.versions.where('projectId').equals(deleting.id).delete()
    setDeleting(null)
    await load()
  }

  const openLink = async () => {
    if (!user || !linkText.trim()) return
    setLinkState('busy')
    const token = shareTokenFrom(linkText)
    const payload = token ? await decodeShare(token) : null
    if (!payload) {
      setLinkState('bad')
      return
    }
    const now = Date.now()
    const project: Project = {
      id: uid('prj'),
      userId: user.id,
      name: payload.name?.trim() || t('dash.sharedName'),
      description: '',
      createdAt: now,
      updatedAt: now,
      room: JSON.parse(JSON.stringify(payload.room)),
      design: JSON.parse(JSON.stringify(payload.design)),
      baseline: JSON.parse(JSON.stringify(payload.design)),
    }
    await db.projects.add(project)
    setLinkText('')
    setLinkState('idle')
    navigate(`/app/p/${project.id}`)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">
            {t('dash.hello')} {user?.name?.split(' ')[0]} 👋
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-400 dark:text-ink-300">{t('dash.sub')}</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-ink-300" />
          <Input className="ps-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('dash.searchPh')} />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          { label: t('dash.statProjects'), value: String(totals.projects) },
          { label: t('dash.statFurniture'), value: String(totals.furniture) },
          { label: t('dash.statArea'), value: `${totals.area.toFixed(1)} م²` },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <div className="num text-xl font-extrabold text-ink-900 dark:text-white">{s.value}</div>
            <div className="mt-0.5 text-[11.5px] font-semibold text-ink-400 dark:text-ink-300">{s.label}</div>
          </Card>
        ))}
      </div>

      <Card className="mt-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <Link2 size={15} className="text-brand-600 dark:text-brand-300" />
          <p className="text-[13px] font-extrabold text-ink-800 dark:text-ink-50">{t('dash.linkTitle')}</p>
        </div>
        <p className="mt-0.5 text-[11.5px] text-ink-400 dark:text-ink-300">{t('dash.linkSub')}</p>
        <div className="mt-2 flex gap-2">
          <Input
            className="min-w-0 flex-1"
            dir="ltr"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={linkText}
            onChange={(e) => { setLinkText(e.target.value); if (linkState === 'bad') setLinkState('idle') }}
            onKeyDown={(e) => { if (e.key === 'Enter') void openLink() }}
            placeholder={t('dash.linkPh')}
            aria-label={t('dash.linkPh')}
          />
          <Button onClick={() => void openLink()} disabled={!linkText.trim() || linkState === 'busy'}>
            {linkState === 'busy' ? t('common.loading') : t('dash.linkCta')}
          </Button>
        </div>
        {linkState === 'bad' && (
          <p className="mt-1.5 text-[11.5px] font-bold text-red-600">{t('dash.linkBad')}</p>
        )}
      </Card>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-[15px] font-extrabold text-ink-800 dark:text-ink-50">{t('dash.projects')}</h2>
        <Link to="/app/new" className="inline-flex items-center gap-1 text-[13px] font-bold text-brand-700 hover:underline dark:text-brand-300">
          <Plus size={15} /> {t('nav.newProject')}
        </Link>
      </div>

      <div className="mt-3">
        {projects === null && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-56 animate-pulse rounded-2xl bg-ink-100 dark:bg-ink-800" />)}
          </div>
        )}

        {projects?.length === 0 && (
          <EmptyState
            icon={<Sparkles size={22} />}
            title={t('dash.empty')}
            body={t('dash.emptySub')}
            action={<Button onClick={() => navigate('/app/new')}><Plus size={16} /> {t('dash.emptyCta')}</Button>}
          />
        )}

        {filtered?.length === 0 && projects!.length > 0 && (
          <p className="py-10 text-center text-sm text-ink-400">{t('dash.noResults')}</p>
        )}

        {filtered && filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <Card key={p.id} className="group relative overflow-hidden transition hover:shadow-lift">
                <button
                  onClick={() => navigate(`/app/p/${p.id}`)}
                  className="block w-full text-start focus-ring"
                  aria-label={`افتح ${p.name}`}
                >
                  <div className="relative h-36 overflow-hidden bg-gradient-to-b from-[#F4EFE5] to-[#E6DECD] p-3 dark:from-ink-700 dark:to-ink-800">
                    <FloorPlan room={p.room} design={p.design} className="mx-auto h-full" fill="#FBF8F1" />
                  </div>
                  <div className="border-t border-ink-100 p-4 dark:border-ink-700">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 text-[14.5px] font-bold text-ink-800 dark:text-ink-50">{p.name}</h3>
                      <Badge tone="neutral">{fmtArea(p.room.width * p.room.depth)}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[12px] text-ink-400 dark:text-ink-400">
                      {p.design.furniture.length} قطعة · {timeAgo(p.updatedAt)}
                    </p>
                  </div>
                </button>

                <div className="absolute end-2 top-2">
                  <IconButton
                    label="خيارات"
                    className="h-8 w-8 bg-white/85 backdrop-blur dark:bg-ink-800/85"
                    onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === p.id ? null : p.id) }}
                  >
                    <MoreHorizontal size={16} />
                  </IconButton>
                  {menuFor === p.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                      <div className="absolute end-0 top-9 z-20 w-40 overflow-hidden rounded-xl border border-ink-100 bg-white py-1 shadow-lift dark:border-ink-700 dark:bg-ink-800">
                        {[
                          { icon: Pencil, label: t('common.rename'), run: () => { setRenaming(p); setRenameValue(p.name); setMenuFor(null) } },
                          { icon: Copy, label: t('common.duplicate'), run: () => void duplicate(p) },
                        ].map((a) => (
                          <button key={a.label} onClick={a.run} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] font-medium text-ink-600 hover:bg-ink-50 dark:text-ink-200 dark:hover:bg-ink-700">
                            <a.icon size={14} /> {a.label}
                          </button>
                        ))}
                        <button onClick={() => { setDeleting(p); setMenuFor(null) }} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20">
                          <Trash2 size={14} /> {t('common.delete')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </Card>
            ))}

            <Link
              to="/app/new"
              className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 text-ink-400 transition hover:border-brand-300 hover:text-brand-600 dark:border-ink-700 dark:hover:border-brand-700"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200"><Plus size={20} /></span>
              <span className="text-[13px] font-bold">{t('nav.newProject')}</span>
            </Link>
          </div>
        )}
      </div>

      <Modal
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title={t('dash.renameTitle')}
        footer={<><Button variant="ghost" onClick={() => setRenaming(null)}>{t('common.cancel')}</Button><Button onClick={() => void doRename()}>{t('common.save')}</Button></>}
      >
        <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={t('dash.deleteTitle')}
        footer={<><Button variant="ghost" onClick={() => setDeleting(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => void doDelete()}>{t('common.delete')}</Button></>}
      >
        {t('dash.deleteBody')}
        {deleting && <p className="mt-2 font-bold text-ink-800 dark:text-ink-100">{deleting.name}</p>}
      </Modal>
    </div>
  )
}
