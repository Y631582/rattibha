export type RoomShape = 'rect' | 'lshape' | 'polygon'

export interface Pt { x: number; z: number }

export type OpeningType = 'door' | 'window'

export interface Opening {
  id: string
  wallIndex: number
  type: OpeningType
  /** distance from the wall start, in meters */
  offset: number
  width: number
  height: number
  /** height of the opening bottom above the floor (0 for a door) */
  sill: number
}

export interface Recess {
  id: string
  wallIndex: number
  offset: number
  width: number
  depth: number
  sill: number
  height: number
}

export interface Column {
  id: string
  /** centre, in room coordinates */
  x: number
  z: number
  width: number
  depth: number
  round?: boolean
}

export interface RoomSpec {
  shape: RoomShape
  /** meters, along X */
  width: number
  /** meters, along Z */
  depth: number
  /** meters, floor to ceiling */
  height: number
  notch: { width: number; depth: number }
  polygon: Pt[]
  wallThickness: number
  openings: Opening[]
  /** free-standing structural columns, floor to ceiling */
  columns?: Column[]
  /** niches cut into a wall: a pocket beyond the wall plane, so wall numbering never shifts */
  recesses?: Recess[]
  /** a ceiling that drops from one side to the other, in meters */
  ceiling?: { slope: number; axis: 'x' | 'z' }
}

export type MaterialKind = 'fabric' | 'wood' | 'metal' | 'glass' | 'paint' | 'stone' | 'rattan' | 'marble' | 'concrete' | 'velvet'

export type FurnitureCategory =
  | 'bedroom' | 'living' | 'office' | 'kitchen' | 'bathroom'
  | 'storage' | 'lighting' | 'decor' | 'outdoor'

export interface FurnitureInstance {
  id: string
  catalogId: string
  /** set when the piece came from his own library, so its photo can follow it */
  personalId?: string
  name: string
  category: FurnitureCategory
  position: { x: number; y: number; z: number }
  rotationY: number
  size: { width: number; height: number; depth: number }
  color: string
  material: MaterialKind
  locked: boolean
  hidden: boolean
  /** 'wall' hangs the piece on a wall face; 'floor' (default) stands it on the floor */
  mount?: 'floor' | 'wall'
  /** which wall it hangs on, when mounted */
  wallIndex?: number
}

export interface SurfaceStyle {
  color: string
  material: MaterialKind
  roughness: number
}

export interface DesignState {
  furniture: FurnitureInstance[]
  wallStyles: Record<string, SurfaceStyle>
  floor: SurfaceStyle
  ceiling: SurfaceStyle
  lighting: 'day' | 'night'
  /** how strong the daylight is and how warm it feels */
  light?: { power: number; warmth: number }
  viewMode: 'realistic' | 'engineering'
  /** dimension lines and labels in the 3D viewport */
  showDims?: boolean
  /** clearance rules in meters, configurable from the analysis panel */
  rules?: ClearanceRules
}

export interface ClearanceRules {
  /** free gap kept between furniture for walking */
  walkway: number
  /** depth kept clear in front of a door */
  door: number
  /** depth needed in front of drawers and doors on furniture */
  drawer: number
}

export interface Project {
  id: string
  userId: string
  name: string
  description: string
  createdAt: number
  updatedAt: number
  room: RoomSpec
  design: DesignState
  /** the room as it was before any design edits, for the before/after compare */
  baseline: DesignState
}

export interface DesignVersion {
  id: string
  projectId: string
  label: string
  createdAt: number
  room: RoomSpec
  design: DesignState
}

export interface User {
  id: string
  name: string
  email: string
  passwordHash: string
  salt: string
  createdAt: number
  avatarColor: string
}

export interface ScanPhoto {
  id: string
  projectId: string
  /** which guided view this picture answers, e.g. wall-1 or op-<opening id> */
  viewId: string
  /** what to call it in the gallery, e.g. «باب ١» */
  label?: string
  dataUrl: string
  brightness: number
  sharpness: number
  createdAt: number
}

export interface PersonalFurniture {
  id: string
  userId: string
  name: string
  category: FurnitureCategory
  baseId: string
  size: { width: number; height: number; depth: number }
  color: string
  material: MaterialKind
  note: string
  /** a photo of the real piece, kept for reference only, never used for measuring */
  photo?: string
  /** whether that photo goes into the exported PDF */
  photoInReport?: boolean
  createdAt: number
}
