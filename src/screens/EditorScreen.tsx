import clsx from 'clsx'
import {
  ArrowLeftRight, Box, ChevronRight, DoorOpen, Grid3x3, Layers, Maximize2, MousePointer2,
  Camera, Download, History, Moon, Move, Redo2, RotateCw, Ruler, Sparkles, Sun, Undo2, X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { DesignScene, defaultView, type CamView } from '../components/CompareScene'
import { Badge, Button, IconButton, Modal, Segmented, Spinner } from '../components/ui'
import { analyze } from '../lib/analysis'
import { db } from '../lib/db'
import { fmtArea, fmtLen, polygonArea, roomPolygon } from '../lib/geometry'
import { t } from '../lib/i18n'
import { SCAN_VIEWS } from '../lib/scan'
import type { ScanPhoto } from '../lib/types'
import { useSession } from '../lib/session'
import { useEditor } from '../store/editor'
import { AddPanel } from '../editor/AddPanel'
import { ExportModal } from '../editor/ExportModal'
import { VersionsModal } from '../editor/VersionsModal'
import { FpsBadge } from '../components/FpsBadge'
import { AnalysisPanel } from '../editor/AnalysisPanel'
import { AssistantPanel } from '../editor/AssistantPanel'
import { PropertiesPanel } from '../editor/PropertiesPanel'
import { Scene } from '../editor/Scene'
import { WallsPanel } from '../editor/WallsPanel'

const panelTitle: Record<string, string> = {
  add: 'مكتبة الأثاث',
  walls: 'الحوائط والأرضية',
  analysis: t('analysis.title'),
}

function SaveStatus() {
  const state = useEditor((s) => s.saveState)
  const at = useEditor((s) => s.lastSavedAt)
  const map = {
    idle: { text: t('editor.save.saved'), cls: 'text-ink-400' },
    dirty: { text: t('editor.save.dirty'), cls: 'text-amber-600 dark:text-amber-400' },
    saving: { text: t('editor.save.saving'), cls: 'text-ink-400' },
    saved: { text: t('editor.save.saved'), cls: 'text-emerald-600 dark:text-emerald-400' },
    error: { text: t('editor.save.error'), cls: 'text-red-600 dark:text-red-400' },
  } as const
  const s = map[state]
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-[11.5px] font-bold', s.cls)} title={at ? new Date(at).toLocaleTimeString('ar-EG') : undefined}>
      {state === 'saving' ? <Spinner className="h-3 w-3" /> : <span className={clsx('h-1.5 w-1.5 rounded-full', state === 'saved' ? 'bg-emerald-500' : state === 'dirty' ? 'bg-amber-500' : state === 'error' ? 'bg-red-500' : 'bg-ink-300')} />}
      {s.text}
    </span>
  )
}

function CompareOverlay({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!
  const before = useMemo(() => analyze(project, project.baseline), [project])
  const after = useMemo(() => analyze(project), [project])
  const [view, setView] = useState<CamView>(() => defaultView(project.room))
  const onMove = useCallback((v: CamView) => setView(v), [])

  const warnBefore = before.findings.filter((f) => f.level !== 'ok').length
  const warnAfter = after.findings.filter((f) => f.level !== 'ok').length
  const sides = [
    { key: 'before', title: t('editor.original'), design: project.baseline, a: before, tone: 'neutral' as const },
    { key: 'after', title: t('editor.current'), design: project.design, a: after, tone: 'brand' as const },
  ]
  const delta = [
    { label: t('analysis.freeArea'), a: fmtArea(before.freeArea), b: fmtArea(after.freeArea) },
    { label: t('analysis.utilization'), a: `${before.utilization.toFixed(0)}%`, b: `${after.utilization.toFixed(0)}%` },
    { label: 'تحذيرات', a: String(warnBefore), b: String(warnAfter) },
  ]

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-sand-50 dark:bg-ink-900">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-ink-100 px-4 dark:border-ink-700">
        <div className="flex items-center gap-2">
          <ArrowLeftRight size={17} className="text-brand-600" />
          <h2 className="text-[15px] font-extrabold text-ink-800 dark:text-ink-50">{t('editor.compare')}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setView(defaultView(project.room))}>رجّع الزاوية</Button>
          <Button size="sm" variant="secondary" onClick={onClose}><X size={14} /> {t('common.close')}</Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 scroll-thin sm:p-4">
        <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2">
          {sides.map((side) => (
            <div key={side.key} className="surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-ink-100 px-3 py-2 dark:border-ink-700">
                <span className="text-[13px] font-bold text-ink-700 dark:text-ink-100">{side.title}</span>
                <Badge tone={side.tone}>{side.design.furniture.length} قطعة</Badge>
              </div>
              <div className="h-[230px] bg-[#F1EBDF] sm:h-[300px]">
                <DesignScene room={project.room} design={side.design} view={view} onMove={onMove} id={side.key} />
              </div>
              <div className="grid grid-cols-2 gap-2 p-3 text-[11.5px]">
                <div><span className="text-ink-400">{t('analysis.footprint')}: </span><span className="num font-bold text-ink-700 dark:text-ink-100">{fmtArea(side.a.footprint)}</span></div>
                <div><span className="text-ink-400">{t('analysis.freeArea')}: </span><span className="num font-bold text-ink-700 dark:text-ink-100">{fmtArea(side.a.freeArea)}</span></div>
                <div><span className="text-ink-400">{t('analysis.utilization')}: </span><span className="num font-bold text-ink-700 dark:text-ink-100">{side.a.utilization.toFixed(0)}%</span></div>
                <div><span className="text-ink-400">تحذيرات: </span><span className="num font-bold text-ink-700 dark:text-ink-100">{side.a.findings.filter((f) => f.level !== 'ok').length}</span></div>
              </div>
            </div>
          ))}
        </div>

        <p className="mx-auto mt-3 max-w-5xl text-center text-[11px] text-ink-400">
          اسحب في أي ناحية عشان تلف الأوضة — الناحيتين بيلفّوا مع بعض بنفس الزاوية.
        </p>

        <div className="surface mx-auto mt-3 max-w-5xl overflow-hidden rounded-2xl">
          <div className="border-b border-ink-100 px-3 py-2 text-[12.5px] font-bold text-ink-700 dark:border-ink-700 dark:text-ink-100">الفرق</div>
          <div className="divide-y divide-ink-100 dark:divide-ink-700">
            {delta.map((d) => (
              <div key={d.label} className="flex items-center justify-between px-3 py-2 text-[12px]">
                <span className="text-ink-500 dark:text-ink-300">{d.label}</span>
                <span className="flex items-center gap-2">
                  <span className="num font-semibold text-ink-400">{d.a}</span>
                  <span className="text-ink-300">←</span>
                  <span className="num font-extrabold text-ink-800 dark:text-ink-50">{d.b}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {project.design.furniture.length === 0 && (
          <p className="mt-3 text-center text-[12.5px] text-ink-400">{t('editor.noChanges')}</p>
        )}
      </div>
    </div>
  )
}

export function EditorScreen() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useSession()
  const project = useEditor((s) => s.project)
  const load = useEditor((s) => s.load)
  const close = useEditor((s) => s.close)
  const saveState = useEditor((s) => s.saveState)
  const markSaving = useEditor((s) => s.markSaving)
  const markSaved = useEditor((s) => s.markSaved)
  const markError = useEditor((s) => s.markError)
  const [missing, setMissing] = useState(false)
  const [compare, setCompare] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [photos, setPhotos] = useState<ScanPhoto[]>([])
  const [showPhotos, setShowPhotos] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [showVersions, setShowVersions] = useState(false)
  const loadedRef = useRef<string | null>(null)

  const tool = useEditor((s) => s.tool)
  const setTool = useEditor((s) => s.setTool)
  const panel = useEditor((s) => s.panel)
  const setPanel = useEditor((s) => s.setPanel)
  const snap = useEditor((s) => s.snap)
  const measure = useEditor((s) => s.measure)
  const setMeasure = useEditor((s) => s.setMeasure)
  const toggleSnap = useEditor((s) => s.toggleSnap)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const canUndo = useEditor((s) => s.history.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const view = useEditor((s) => s.view)
  const setView = useEditor((s) => s.setView)
  const ortho = useEditor((s) => s.ortho)
  const setOrtho = useEditor((s) => s.setOrtho)
  const select = useEditor((s) => s.select)
  const selectedId = useEditor((s) => s.selectedId)
  const removeFurniture = useEditor((s) => s.removeFurniture)
  const duplicateFurniture = useEditor((s) => s.duplicateFurniture)

  useEffect(() => {
    if (!id || !user) return
    if (loadedRef.current === id) return
    void db.projects.get(id).then((p) => {
      if (p && p.userId === user.id) { load(p); loadedRef.current = id } else setMissing(true)
    })
  }, [id, user, load])

  useEffect(() => () => close(), [close])

  // the pictures taken during the guided scan, if this project came from one
  useEffect(() => {
    if (!project) return
    let alive = true
    db.scans.where('projectId').equals(project.id).toArray()
      .then((rows) => {
        if (!alive) return
        const order = (id: string) => SCAN_VIEWS.findIndex((v) => v.id === id)
        setPhotos(rows.slice().sort((a, b) => order(a.viewId) - order(b.viewId)))
      })
      .catch(() => {})
    return () => { alive = false }
  }, [project?.id])

  // autosave, debounced
  useEffect(() => {
    if (!project || saveState !== 'dirty') return
    const handle = setTimeout(async () => {
      markSaving()
      try {
        await db.projects.put({ ...project, updatedAt: Date.now() })
        markSaved(Date.now())
      } catch {
        markError()
      }
    }, 700)
    return () => clearTimeout(handle)
  }, [project, saveState, markSaving, markSaved, markError])

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const meta = e.ctrlKey || e.metaKey
      if (meta && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return }
      if (meta && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return }
      if (meta && e.key.toLowerCase() === 'd' && selectedId) { e.preventDefault(); duplicateFurniture(selectedId); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) { e.preventDefault(); removeFurniture(selectedId); return }
      if (e.key === 'Escape') { select(null); return }
      if (!meta && e.key.toLowerCase() === 'g') setTool('translate')
      if (!meta && e.key.toLowerCase() === 'r') setTool('rotate')
      if (!meta && e.key.toLowerCase() === 's') setTool('scale')
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!selectedId) return
        e.preventDefault()
        const step = snap ? 0.05 : 0.01
        const st = useEditor.getState()
        const item = st.project?.design.furniture.find((f) => f.id === selectedId)
        if (!item) return
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dz = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        st.updateFurniture(selectedId, { position: { ...item.position, x: +(item.position.x + dx).toFixed(3), z: +(item.position.z + dz).toFixed(3) } })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, select, selectedId, removeFurniture, duplicateFurniture, setTool, snap])

  const analysis = useMemo(() => (project ? analyze(project) : null), [project])
  const floorArea = useMemo(() => (project ? polygonArea(roomPolygon(project.room)) : 0), [project])

  const openPanel = useCallback((p: 'add' | 'walls' | 'analysis' | 'assistant') => {
    // set the panel outright: setPanel toggles, which would close it on mobile
    useEditor.setState({ panel: p })
    setPanelOpen(true)
  }, [])

  if (missing) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-lg font-bold text-ink-800 dark:text-ink-100">المشروع مش موجود</p>
        <p className="text-sm text-ink-400">ممكن يكون اتمسح من على الجهاز ده.</p>
        <Button onClick={() => navigate('/app')}>رجوع للمشاريع</Button>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-full items-center justify-center gap-2 text-sm text-ink-400">
        <Spinner /> {t('common.loading')}
      </div>
    )
  }

  const tools = [
    { id: 'select' as const, icon: MousePointer2, label: t('editor.select') },
    { id: 'translate' as const, icon: Move, label: t('editor.move') },
    { id: 'rotate' as const, icon: RotateCw, label: t('editor.rotate') },
    { id: 'scale' as const, icon: Maximize2, label: t('editor.scale') },
  ]

  const panelContent = panel === 'add' ? <AddPanel /> : panel === 'walls' ? <WallsPanel /> : panel === 'assistant' ? <AssistantPanel /> : <AnalysisPanel />
  const showProps = panel === 'add' && selectedId

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-ink-900">
      {/* top bar */}
      <header className="z-20 flex h-14 shrink-0 items-center gap-2 border-b border-ink-100 bg-white px-2 dark:border-ink-700 dark:bg-ink-900 sm:px-3">
        <button
          onClick={() => navigate('/app')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800"
          aria-label={t('common.back')}
        >
          <ChevronRight size={20} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-[14px] font-extrabold text-ink-900 dark:text-white">{project.name}</h1>
          <SaveStatus />
        </div>

        <div className="ms-auto flex items-center gap-1">
          <IconButton label={t('editor.undo')} onClick={undo} disabled={!canUndo} className="disabled:opacity-35"><Undo2 size={17} /></IconButton>
          <IconButton label={t('editor.redo')} onClick={redo} disabled={!canRedo} className="disabled:opacity-35"><Redo2 size={17} /></IconButton>
          <div className="mx-1 hidden h-6 w-px bg-ink-200 dark:bg-ink-700 sm:block" />
          <div className="hidden sm:block">
            <Segmented
              size="sm"
              value={project.design.viewMode}
              onChange={(v) => useEditor.getState().patchDesign({ viewMode: v })}
              options={[{ value: 'realistic', label: t('editor.realistic') }, { value: 'engineering', label: t('editor.engineering') }]}
            />
          </div>
          <IconButton
            label={project.design.lighting === 'night' ? t('editor.day') : t('editor.night')}
            onClick={() => useEditor.getState().patchDesign({ lighting: project.design.lighting === 'night' ? 'day' : 'night' })}
          >
            {project.design.lighting === 'night' ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
          <Button size="sm" variant="secondary" onClick={() => setCompare(true)} className="hidden sm:inline-flex">
            <ArrowLeftRight size={14} /> {t('editor.compare')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowVersions(true)} className="hidden sm:inline-flex">
            <History size={14} /> النسخ
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowExport(true)} className="hidden sm:inline-flex">
            <Download size={14} /> تصدير
          </Button>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <Scene />

        {/* view controls */}
        <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-xl bg-white/92 p-1 shadow-lift backdrop-blur dark:bg-ink-800/92">
            {(['iso', 'top', 'front', 'side'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={clsx('rounded-lg px-2 py-1 text-[11.5px] font-bold transition', view === v ? 'bg-brand-600 text-white' : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700')}
              >
                {v === 'iso' ? t('editor.iso') : v === 'top' ? t('editor.top') : v === 'front' ? t('editor.front') : t('editor.side')}
              </button>
            ))}
            <div className="mx-0.5 h-5 w-px bg-ink-200 dark:bg-ink-700" />
            <button
              onClick={() => setOrtho(!ortho)}
              className={clsx('rounded-lg px-2 py-1 text-[11.5px] font-bold transition', ortho ? 'bg-brand-600 text-white' : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700')}
              title="إسقاط متوازي"
            >
              مسطح
            </button>
            <button
              onClick={toggleSnap}
              className={clsx('flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold transition', snap ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200' : 'text-ink-400')}
              title={t('editor.snap')}
            >
              <Grid3x3 size={13} /> 5 سم
            </button>
            <button
              onClick={() => setMeasure(!measure)}
              className={clsx('flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold transition', measure ? 'bg-brass-400 text-ink-900' : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700')}
              title="قيس مسافة بين نقطتين"
            >
              <ArrowLeftRight size={13} /> مسافة
            </button>
            <button
              onClick={() => useEditor.getState().patchDesign({ showDims: !project.design.showDims })}
              className={clsx('flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold transition', project.design.showDims ? 'bg-brand-600 text-white' : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700')}
              title="خطوط القياس"
            >
              <Ruler size={13} /> قياس
            </button>
          </div>
        </div>

        {/* tools */}
        <div className="absolute bottom-16 start-2 z-10 flex flex-row gap-1 rounded-2xl bg-white/92 p-1.5 shadow-lift backdrop-blur dark:bg-ink-800/92 lg:bottom-auto lg:top-20 lg:flex-col">
          {tools.map((tl) => (
            <IconButton key={tl.id} label={tl.label} active={tool === tl.id} onClick={() => setTool(tl.id)}>
              <tl.icon size={18} />
            </IconButton>
          ))}
          <div className="my-1 hidden h-px w-6 self-center bg-ink-200 dark:bg-ink-700 lg:block" />
          <div className="mx-1 w-px self-center bg-ink-200 dark:bg-ink-700 lg:hidden lg:w-6 lg:my-1" />
          <IconButton label={t('editor.add')} active={panel === 'add' && panelOpen} onClick={() => openPanel('add')}><Layers size={18} /></IconButton>
          <IconButton label={t('editor.walls')} active={panel === 'walls' && panelOpen} onClick={() => openPanel('walls')}><DoorOpen size={18} /></IconButton>
          <IconButton label={t('editor.analysis')} active={panel === 'analysis' && panelOpen} onClick={() => openPanel('analysis')}><Ruler size={18} /></IconButton>
          <IconButton label="المساعد" active={panel === 'assistant' && panelOpen} onClick={() => openPanel('assistant')}><Sparkles size={18} /></IconButton>
          {photos.length > 0 && (
            <IconButton label="صور الأوضة" active={showPhotos} onClick={() => setShowPhotos(true)}><Camera size={18} /></IconButton>
          )}
        </div>

        {/* panel */}
        <div className={clsx(
          'absolute z-10 flex flex-col overflow-hidden bg-white shadow-lift transition-transform dark:bg-ink-800',
          'inset-x-0 bottom-[124px] max-h-[42%] rounded-t-2xl',
          'lg:inset-y-3 lg:bottom-3 lg:start-auto lg:end-3 lg:w-[330px] lg:max-h-none lg:rounded-2xl',
          panelOpen ? 'translate-y-0' : 'pointer-events-none translate-y-full lg:hidden',
        )}>
          <div className="flex shrink-0 items-center justify-between border-b border-ink-100 px-3 py-2 dark:border-ink-700">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-extrabold text-ink-800 dark:text-ink-50">{showProps ? t('editor.properties') : panelTitle[panel]}</span>
              {showProps && (
                <button onClick={() => select(null)} className="text-[11px] font-bold text-brand-700 dark:text-brand-300">رجوع للأثاث</button>
              )}
            </div>
            <IconButton label={t('common.close')} className="h-8 w-8" onClick={() => { setPanelOpen(false); setPanel('none') }}><X size={16} /></IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
            {showProps ? <PropertiesPanel /> : panelContent}
          </div>
        </div>

        {/* status bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 border-t border-ink-100/80 bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-ink-500 backdrop-blur dark:border-ink-700/80 dark:bg-ink-900/85 dark:text-ink-300">
          <div className="flex items-center gap-3">
            <FpsBadge />
            <span className="inline-flex items-center gap-1"><Box size={12} /> {fmtArea(floorArea)}</span>
            <span className="hidden sm:inline">{project.design.furniture.length} قطعة</span>
            {analysis && analysis.findings.some((f) => f.level === 'error') && (
              <button onClick={() => openPanel('analysis')} className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-bold text-red-700 dark:bg-red-900/30 dark:text-red-300">
                {analysis.findings.filter((f) => f.level === 'error').length} مشكلة
              </button>
            )}
            {analysis && !analysis.findings.some((f) => f.level === 'error') && (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">سليم</span>
            )}
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <span>{fmtLen(project.room.width)} × {fmtLen(project.room.depth)} × {fmtLen(project.room.height)}</span>
            <span className="text-ink-300">{selectedId ? 'قطعة محددة' : ''}</span>
          </div>
        </div>

        {/* mobile compare + export */}
        <button
          onClick={() => setCompare(true)}
          className="absolute end-2 top-32 z-10 flex h-9 items-center gap-1 rounded-xl bg-white/92 px-2.5 text-[11.5px] font-bold text-ink-600 shadow-lift backdrop-blur sm:hidden dark:bg-ink-800/92 dark:text-ink-200"
        >
          <ArrowLeftRight size={14} /> {t('editor.compare')}
        </button>
        <button
          onClick={() => setShowExport(true)}
          className="absolute end-2 top-44 z-10 flex h-9 items-center gap-1 rounded-xl bg-white/92 px-2.5 text-[11.5px] font-bold text-ink-600 shadow-lift backdrop-blur sm:hidden dark:bg-ink-800/92 dark:text-ink-200"
        >
          <Download size={14} /> تصدير
        </button>
        <button
          onClick={() => setShowVersions(true)}
          className="absolute end-2 top-56 z-10 flex h-9 items-center gap-1 rounded-xl bg-white/92 px-2.5 text-[11.5px] font-bold text-ink-600 shadow-lift backdrop-blur sm:hidden dark:bg-ink-800/92 dark:text-ink-200"
        >
          <History size={14} /> النسخ
        </button>
      </div>

      {compare && <CompareOverlay onClose={() => setCompare(false)} />}

      <ExportModal open={showExport} onClose={() => setShowExport(false)} />

      <VersionsModal open={showVersions} onClose={() => setShowVersions(false)} />

      <Modal open={showPhotos} onClose={() => setShowPhotos(false)} title="صور الأوضة" wide>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {photos.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-xl border border-ink-100 dark:border-ink-700">
              <img src={p.dataUrl} alt={p.label ?? SCAN_VIEWS.find((v) => v.id === p.viewId)?.label ?? 'صورة'} className="h-32 w-full object-cover" />
              <div className="flex items-center justify-between px-2 py-1.5">
                <span className="text-[11px] font-bold text-ink-600 dark:text-ink-200">
                  {p.label ?? SCAN_VIEWS.find((v) => v.id === p.viewId)?.label ?? 'صورة'}
                </span>
                <span className="num text-[10px] text-ink-400">{Math.round(p.brightness)} · {Math.round(p.sharpness)}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-ink-400">الصور دي اتصورت وقت المسح وبتتحفظ مع المشروع على جهازك.</p>
      </Modal>
    </div>
  )
}
