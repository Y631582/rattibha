import { create } from 'zustand'
import { CATALOG_BY_ID } from '../lib/catalog'
import { placeOnWall, uid } from '../lib/geometry'
import type { DesignState, FurnitureInstance, MaterialKind, Project, RoomSpec, SurfaceStyle } from '../lib/types'
import type { WalkPath } from '../lib/walk'

export type Tool = 'select' | 'translate' | 'rotate' | 'scale'
export type PanelKind = 'add' | 'walls' | 'analysis' | 'assistant' | 'none'
export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'
export type ViewName = 'iso' | 'top' | 'front' | 'side'

export interface EditorStore {
  project: Project | null
  selectedId: string | null
  selectedWall: number | null
  selectedColumn: string | null
  tool: Tool
  panel: PanelKind
  snap: boolean
  view: ViewName
  ortho: boolean
  compare: boolean
  measure: boolean
  measureA: { x: number; z: number } | null
  measureB: { x: number; z: number } | null
  /** the two pieces the walk check runs between */
  walkFrom: string | null
  walkTo: string | null
  walkPath: WalkPath | null
  /** bumped to ask the 3D scene for a high-quality still */
  shotRequest: number
  shot: string | null
  requestShot: () => void
  setShot: (s: string | null) => void
  setWalkFrom: (id: string | null) => void
  setWalkTo: (id: string | null) => void
  setWalkPath: (p: WalkPath | null) => void
  addMeasurePoint: (p: { x: number; z: number }) => void
  history: DesignState[]
  future: DesignState[]
  saveState: SaveState
  lastSavedAt: number | null
  load: (p: Project) => void
  close: () => void
  select: (id: string | null) => void
  selectWall: (index: number | null) => void
  selectColumn: (id: string | null) => void
  setTool: (t: Tool) => void
  setPanel: (p: PanelKind) => void
  toggleSnap: () => void
  setView: (v: ViewName) => void
  setOrtho: (v: boolean) => void
  setCompare: (v: boolean) => void
  setMeasure: (v: boolean) => void
  beginChange: () => void
  patchDesign: (patch: Partial<DesignState>) => void
  addFurniture: (catalogId: string, at?: { x: number; z: number }) => void
  updateFurniture: (id: string, patch: Partial<FurnitureInstance>) => void
  removeFurniture: (id: string) => void
  duplicateFurniture: (id: string) => void
  setWallStyle: (wallIndex: number, patch: Partial<SurfaceStyle>) => void
  setRoom: (room: RoomSpec) => void
  restoreDesign: (room: RoomSpec, design: DesignState) => void
  setMount: (id: string, mount: 'floor' | 'wall') => void
  slideOnWall: (id: string, along: number, height: number) => void
  undo: () => void
  redo: () => void
  markSaving: () => void
  markSaved: (at: number) => void
  markError: () => void
}

const clone = (d: DesignState): DesignState => JSON.parse(JSON.stringify(d))

export const useEditor = create<EditorStore>((set, get) => ({
  project: null,
  selectedId: null,
  selectedWall: null,
  selectedColumn: null,
  tool: 'translate',
  panel: 'add',
  snap: true,
  view: 'iso',
  ortho: false,
  compare: false,
  measure: false,
  measureA: null,
  measureB: null,
  walkFrom: null,
  walkTo: null,
  walkPath: null,
  shotRequest: 0,
  shot: null,
  history: [],
  future: [],
  saveState: 'idle',
  lastSavedAt: null,

  load: (p) => set({
    project: p, selectedId: null, selectedWall: null, selectedColumn: null, history: [], future: [],
    saveState: 'saved', lastSavedAt: p.updatedAt, compare: false, tool: 'translate', panel: 'add',
    walkFrom: null, walkTo: null, walkPath: null,
  }),
  close: () => set({ project: null, selectedId: null, history: [], future: [] }),
  select: (id) => set({ selectedId: id, selectedWall: null, selectedColumn: null }),
  selectWall: (index) => set({ selectedWall: index, selectedId: null, selectedColumn: null }),
  selectColumn: (id) => set({ selectedColumn: id, selectedId: null, selectedWall: null }),
  setTool: (tool) => set({ tool }),
  setPanel: (panel) => set((s) => ({ panel: s.panel === panel ? 'none' : panel })),
  toggleSnap: () => set((s) => ({ snap: !s.snap })),
  setView: (view) => set({ view }),
  setOrtho: (ortho) => set({ ortho }),
  setCompare: (compare) => set({ compare }),
  setMeasure: (measure) => set({ measure, measureA: null, measureB: null }),
  addMeasurePoint: (p) => set((s) => (!s.measureA || s.measureB ? { measureA: p, measureB: null } : { measureB: p })),
  setWalkFrom: (id) => set({ walkFrom: id, walkPath: null }),
  setWalkTo: (id) => set({ walkTo: id, walkPath: null }),
  setWalkPath: (p) => set({ walkPath: p }),
  requestShot: () => set((s) => ({ shotRequest: s.shotRequest + 1, shot: null })),
  setShot: (shot) => set({ shot }),

  beginChange: () => {
    const { project, history } = get()
    if (!project) return
    set({ history: [...history, clone(project.design)].slice(-40), future: [] })
  },

  patchDesign: (patch) => {
    const { project, history } = get()
    if (!project) return
    set({
      project: { ...project, design: { ...project.design, ...patch }, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      saveState: 'dirty',
    })
  },

  addFurniture: (catalogId, at) => {
    const { project, history } = get()
    const item = CATALOG_BY_ID[catalogId]
    if (!project || !item) return
    const f: FurnitureInstance = {
      id: uid('fur'),
      catalogId,
      name: item.name,
      category: item.category,
      position: { x: +(at?.x ?? 0).toFixed(3), y: 0, z: +(at?.z ?? 0).toFixed(3) },
      rotationY: 0,
      size: { ...item.size },
      color: item.color,
      material: item.material,
      locked: false,
      hidden: false,
    }
    set({
      project: { ...project, design: { ...project.design, furniture: [...project.design.furniture, f] }, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      selectedId: f.id,
      selectedWall: null,
      saveState: 'dirty',
    })
  },

  updateFurniture: (id, patch) => {
    const { project } = get()
    if (!project) return
    set({
      project: {
        ...project,
        design: {
          ...project.design,
          furniture: project.design.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        },
        updatedAt: Date.now(),
      },
      saveState: 'dirty',
    })
  },

  removeFurniture: (id) => {
    const { project, history } = get()
    if (!project) return
    set({
      project: { ...project, design: { ...project.design, furniture: project.design.furniture.filter((f) => f.id !== id) }, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      selectedId: null,
      saveState: 'dirty',
    })
  },

  duplicateFurniture: (id) => {
    const { project, history } = get()
    if (!project) return
    const src = project.design.furniture.find((f) => f.id === id)
    if (!src) return
    const copy: FurnitureInstance = {
      ...(JSON.parse(JSON.stringify(src)) as FurnitureInstance),
      id: uid('fur'),
      position: { ...src.position, x: src.position.x + 0.4, z: src.position.z + 0.4 },
      locked: false,
    }
    set({
      project: { ...project, design: { ...project.design, furniture: [...project.design.furniture, copy] }, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      selectedId: copy.id,
      saveState: 'dirty',
    })
  },

  setWallStyle: (wallIndex, patch) => {
    const { project, history } = get()
    if (!project) return
    const key = String(wallIndex)
    const current = project.design.wallStyles[key] ?? { color: '#EDE7DD', material: 'paint' as MaterialKind, roughness: 0.9 }
    set({
      project: {
        ...project,
        design: { ...project.design, wallStyles: { ...project.design.wallStyles, [key]: { ...current, ...patch } } },
        updatedAt: Date.now(),
      },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      saveState: 'dirty',
    })
  },

  setMount: (id, mount) => {
    const { project, history } = get()
    if (!project) return
    const f = project.design.furniture.find((x) => x.id === id)
    if (!f) return
    const next = mount === 'wall'
      ? { ...f, mount, ...placeOnWall(f, project.room) }
      : { ...f, mount: 'floor' as const, wallIndex: undefined, position: { ...f.position, y: 0 } }
    set({
      project: { ...project, design: { ...project.design, furniture: project.design.furniture.map((x) => (x.id === id ? next : x)) }, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      saveState: 'dirty',
    })
  },

  slideOnWall: (id, along, height) => {
    const { project } = get()
    if (!project) return
    const f = project.design.furniture.find((x) => x.id === id)
    if (!f || f.mount !== 'wall') return
    const placed = placeOnWall(f, project.room, along, height)
    set({
      project: {
        ...project,
        design: { ...project.design, furniture: project.design.furniture.map((x) => (x.id === id ? { ...x, ...placed } : x)) },
        updatedAt: Date.now(),
      },
      saveState: 'dirty',
    })
  },

  restoreDesign: (room, design) => {
    const { project, history } = get()
    if (!project) return
    set({
      project: { ...project, room, design: clone(design), updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      selectedId: null,
      selectedWall: null,
      saveState: 'dirty',
    })
  },

  setRoom: (room) => {
    const { project, history } = get()
    if (!project) return
    set({
      project: { ...project, room, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: [],
      saveState: 'dirty',
    })
  },

  undo: () => {
    const { project, history, future } = get()
    if (!project || history.length === 0) return
    const prev = history[history.length - 1]
    set({
      project: { ...project, design: prev, updatedAt: Date.now() },
      history: history.slice(0, -1),
      future: [clone(project.design), ...future].slice(0, 40),
      saveState: 'dirty',
    })
  },

  redo: () => {
    const { project, history, future } = get()
    if (!project || future.length === 0) return
    const next = future[0]
    set({
      project: { ...project, design: next, updatedAt: Date.now() },
      history: [...history, clone(project.design)].slice(-40),
      future: future.slice(1),
      saveState: 'dirty',
    })
  },

  markSaving: () => set({ saveState: 'saving' }),
  markSaved: (at) => set({ saveState: 'saved', lastSavedAt: at }),
  markError: () => set({ saveState: 'error' }),
}))
