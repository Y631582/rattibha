import type { FurnitureCategory, MaterialKind } from './types'

export type PartRole = 'main' | 'accent' | 'wood' | 'dark' | 'white' | 'metal' | 'glass'

export interface Part {
  role: PartRole
  /** centre position and size, as fractions of the instance's width / height / depth */
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  kind?: 'box' | 'cylinder'
}

export interface CatalogItem {
  id: string
  name: string
  category: FurnitureCategory
  size: { width: number; height: number; depth: number }
  color: string
  material: MaterialKind
  /** false for things that lie flat on the floor and shouldn't count as obstacles */
  obstacle?: boolean
  /** opens drawers or doors on its front face, so it needs clearance there */
  drawers?: boolean
  parts: Part[]
}

export const ROLE_COLORS: Record<Exclude<PartRole, 'main'>, string> = {
  accent: '#7A5C43',
  wood: '#8A5A38',
  dark: '#23262B',
  white: '#F1EDE4',
  metal: '#9BA4AE',
  glass: '#BFD6DE',
}

export function materialProps(kind: MaterialKind): { roughness: number; metalness: number } {
  switch (kind) {
    case 'fabric': return { roughness: 0.95, metalness: 0 }
    case 'wood': return { roughness: 0.6, metalness: 0.05 }
    case 'metal': return { roughness: 0.3, metalness: 0.75 }
    case 'glass': return { roughness: 0.08, metalness: 0.1 }
    case 'stone': return { roughness: 0.75, metalness: 0.02 }
    case 'rattan': return { roughness: 0.85, metalness: 0 }
    case 'marble': return { roughness: 0.22, metalness: 0.06 }
    case 'concrete': return { roughness: 0.98, metalness: 0 }
    case 'velvet': return { roughness: 0.7, metalness: 0.02 }
    default: return { roughness: 0.8, metalness: 0 }
  }
}

const legs = (h: number, thick: number, inset: number): Part[] => {
  const y = h / 2
  const xs = [inset, 1 - inset]
  const zs = [inset, 1 - inset]
  const out: Part[] = []
  for (const x of xs) for (const z of zs) {
    out.push({ role: 'metal', x, y, z, w: thick, h, d: thick, kind: 'box' })
  }
  return out
}

export const CATALOG: CatalogItem[] = [
  {
    id: 'bed-double', name: 'سرير دوبل', category: 'bedroom',
    size: { width: 1.6, height: 0.9, depth: 2.05 }, color: '#C9BFB2', material: 'fabric',
    parts: [
      { role: 'wood', x: 0.5, y: 0.13, z: 0.5, w: 1, h: 0.22, d: 0.98 },
      { role: 'white', x: 0.5, y: 0.36, z: 0.55, w: 0.94, h: 0.22, d: 0.86 },
      { role: 'main', x: 0.5, y: 0.5, z: 0.62, w: 0.92, h: 0.1, d: 0.56 },
      { role: 'wood', x: 0.5, y: 0.55, z: 0.02, w: 1, h: 0.98, d: 0.05 },
      { role: 'white', x: 0.3, y: 0.47, z: 0.2, w: 0.3, h: 0.1, d: 0.14 },
      { role: 'white', x: 0.7, y: 0.47, z: 0.2, w: 0.3, h: 0.1, d: 0.14 },
    ],
  },
  {
    id: 'wardrobe', name: 'دولاب', category: 'bedroom',
    size: { width: 1.8, height: 2.2, depth: 0.6 }, color: '#B7A28A', material: 'wood', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.52, z: 0.5, w: 1, h: 0.94, d: 1 },
      { role: 'dark', x: 0.5, y: 0.02, z: 0.5, w: 0.97, h: 0.04, d: 0.95 },
      { role: 'accent', x: 0.25, y: 0.53, z: 0.02, w: 0.46, h: 0.9, d: 0.03 },
      { role: 'accent', x: 0.75, y: 0.53, z: 0.02, w: 0.46, h: 0.9, d: 0.03 },
      { role: 'metal', x: 0.47, y: 0.5, z: 0.01, w: 0.02, h: 0.12, d: 0.02 },
      { role: 'metal', x: 0.53, y: 0.5, z: 0.01, w: 0.02, h: 0.12, d: 0.02 },
    ],
  },
  {
    id: 'nightstand', name: 'كومودينو', category: 'bedroom',
    size: { width: 0.45, height: 0.55, depth: 0.4 }, color: '#B7A28A', material: 'wood', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 1, d: 1 },
      { role: 'dark', x: 0.5, y: 0.72, z: 0.02, w: 0.86, h: 0.01, d: 0.02 },
      { role: 'metal', x: 0.5, y: 0.62, z: 0.01, w: 0.2, h: 0.04, d: 0.02 },
    ],
  },
  {
    id: 'dresser', name: 'تسريحة', category: 'bedroom',
    size: { width: 1.2, height: 0.8, depth: 0.5 }, color: '#B7A28A', material: 'wood', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 1, d: 1 },
      { role: 'accent', x: 0.5, y: 0.82, z: 0.02, w: 0.9, h: 0.24, d: 0.03 },
      { role: 'accent', x: 0.5, y: 0.52, z: 0.02, w: 0.9, h: 0.24, d: 0.03 },
      { role: 'accent', x: 0.5, y: 0.22, z: 0.02, w: 0.9, h: 0.24, d: 0.03 },
      { role: 'metal', x: 0.5, y: 0.82, z: 0.005, w: 0.22, h: 0.03, d: 0.02 },
      { role: 'metal', x: 0.5, y: 0.52, z: 0.005, w: 0.22, h: 0.03, d: 0.02 },
      { role: 'metal', x: 0.5, y: 0.22, z: 0.005, w: 0.22, h: 0.03, d: 0.02 },
    ],
  },
  {
    id: 'sofa-3', name: 'كنبة 3 مقاعد', category: 'living',
    size: { width: 2.1, height: 0.85, depth: 0.9 }, color: '#7C8794', material: 'fabric',
    parts: [
      { role: 'main', x: 0.5, y: 0.2, z: 0.5, w: 1, h: 0.3, d: 1 },
      { role: 'main', x: 0.5, y: 0.62, z: 0.08, w: 1, h: 0.46, d: 0.16 },
      { role: 'main', x: 0.035, y: 0.42, z: 0.5, w: 0.07, h: 0.46, d: 0.98 },
      { role: 'main', x: 0.965, y: 0.42, z: 0.5, w: 0.07, h: 0.46, d: 0.98 },
      { role: 'accent', x: 0.28, y: 0.4, z: 0.55, w: 0.4, h: 0.12, d: 0.78 },
      { role: 'accent', x: 0.72, y: 0.4, z: 0.55, w: 0.4, h: 0.12, d: 0.78 },
      { role: 'dark', x: 0.12, y: 0.02, z: 0.5, w: 0.06, h: 0.04, d: 0.9 },
      { role: 'dark', x: 0.88, y: 0.02, z: 0.5, w: 0.06, h: 0.04, d: 0.9 },
    ],
  },
  {
    id: 'armchair', name: 'فوتيه', category: 'living',
    size: { width: 0.85, height: 0.8, depth: 0.85 }, color: '#8D7B68', material: 'fabric',
    parts: [
      { role: 'main', x: 0.5, y: 0.22, z: 0.5, w: 1, h: 0.32, d: 1 },
      { role: 'main', x: 0.5, y: 0.62, z: 0.1, w: 1, h: 0.5, d: 0.18 },
      { role: 'main', x: 0.06, y: 0.45, z: 0.5, w: 0.12, h: 0.44, d: 0.98 },
      { role: 'main', x: 0.94, y: 0.45, z: 0.5, w: 0.12, h: 0.44, d: 0.98 },
      { role: 'dark', x: 0.12, y: 0.02, z: 0.5, w: 0.08, h: 0.04, d: 0.86 },
      { role: 'dark', x: 0.88, y: 0.02, z: 0.5, w: 0.08, h: 0.04, d: 0.86 },
    ],
  },
  {
    id: 'coffee-table', name: 'طربيزة قهوة', category: 'living',
    size: { width: 1.0, height: 0.42, depth: 0.6 }, color: '#8A5A38', material: 'wood',
    parts: [
      { role: 'main', x: 0.5, y: 0.95, z: 0.5, w: 1, h: 0.09, d: 1 },
      ...legs(0.9, 0.06, 0.08),
      { role: 'wood', x: 0.5, y: 0.32, z: 0.5, w: 0.9, h: 0.03, d: 0.85 },
    ],
  },
  {
    id: 'dining-table', name: 'سفرة', category: 'living',
    size: { width: 1.6, height: 0.75, depth: 0.9 }, color: '#8A5A38', material: 'wood',
    parts: [
      { role: 'main', x: 0.5, y: 0.96, z: 0.5, w: 1, h: 0.07, d: 1 },
      ...legs(0.94, 0.05, 0.06),
    ],
  },
  {
    id: 'tv-unit', name: 'شاشة تلفزيون', category: 'living',
    size: { width: 1.3, height: 0.75, depth: 0.3 }, color: '#22262B', material: 'metal',
    parts: [
      { role: 'dark', x: 0.5, y: 0.9, z: 0.45, w: 1, h: 0.58, d: 0.06 },
      { role: 'metal', x: 0.5, y: 0.35, z: 0.5, w: 0.08, h: 0.32, d: 0.12 },
      { role: 'dark', x: 0.5, y: 0.04, z: 0.5, w: 0.4, h: 0.05, d: 0.6 },
    ],
  },
  {
    id: 'rug', name: 'سجادة', category: 'decor',
    size: { width: 2.0, height: 0.02, depth: 1.4 }, color: '#B99E80', material: 'fabric', obstacle: false,
    parts: [{ role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 1, d: 1 }],
  },
  {
    id: 'desk', name: 'مكتب', category: 'office',
    size: { width: 1.2, height: 0.75, depth: 0.6 }, color: '#B7A28A', material: 'wood',
    parts: [
      { role: 'main', x: 0.5, y: 0.97, z: 0.5, w: 1, h: 0.06, d: 1 },
      ...legs(0.94, 0.05, 0.06),
    ],
  },
  {
    id: 'chair', name: 'كرسي', category: 'office',
    size: { width: 0.5, height: 0.9, depth: 0.5 }, color: '#3C4652', material: 'fabric',
    parts: [
      { role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 0.94, h: 0.08, d: 0.9 },
      { role: 'main', x: 0.5, y: 0.78, z: 0.08, w: 0.94, h: 0.42, d: 0.1 },
      ...legs(0.48, 0.06, 0.08),
    ],
  },
  {
    id: 'shelf', name: 'رفوف', category: 'storage',
    size: { width: 0.9, height: 1.8, depth: 0.32 }, color: '#B7A28A', material: 'wood', drawers: true,
    parts: [
      { role: 'main', x: 0.03, y: 0.5, z: 0.5, w: 0.06, h: 1, d: 1 },
      { role: 'main', x: 0.97, y: 0.5, z: 0.5, w: 0.06, h: 1, d: 1 },
      { role: 'main', x: 0.5, y: 0.02, z: 0.5, w: 1, h: 0.04, d: 1 },
      { role: 'main', x: 0.5, y: 0.26, z: 0.5, w: 1, h: 0.03, d: 1 },
      { role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 0.03, d: 1 },
      { role: 'main', x: 0.5, y: 0.74, z: 0.5, w: 1, h: 0.03, d: 1 },
      { role: 'main', x: 0.5, y: 0.98, z: 0.5, w: 1, h: 0.04, d: 1 },
      { role: 'accent', x: 0.5, y: 0.5, z: 0.04, w: 1, h: 1, d: 0.03 },
    ],
  },
  {
    id: 'cabinet', name: 'دولاب تخزين', category: 'storage',
    size: { width: 1.0, height: 1.0, depth: 0.45 }, color: '#B7A28A', material: 'wood', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.52, z: 0.5, w: 1, h: 0.96, d: 1 },
      { role: 'accent', x: 0.5, y: 0.52, z: 0.02, w: 0.92, h: 0.88, d: 0.03 },
      { role: 'metal', x: 0.5, y: 0.52, z: 0.005, w: 0.2, h: 0.03, d: 0.02 },
    ],
  },
  {
    id: 'kitchen-counter', name: 'وحدة مطبخ', category: 'kitchen',
    size: { width: 1.2, height: 0.9, depth: 0.6 }, color: '#D6D2CA', material: 'stone', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.94, z: 0.5, w: 1, h: 0.07, d: 1 },
      { role: 'white', x: 0.5, y: 0.45, z: 0.5, w: 0.96, h: 0.86, d: 0.92 },
      { role: 'dark', x: 0.5, y: 0.02, z: 0.5, w: 0.96, h: 0.04, d: 0.92 },
      { role: 'metal', x: 0.3, y: 0.72, z: 0.02, w: 0.25, h: 0.02, d: 0.03 },
      { role: 'metal', x: 0.7, y: 0.72, z: 0.02, w: 0.25, h: 0.02, d: 0.03 },
    ],
  },
  {
    id: 'fridge', name: 'تلاجة', category: 'kitchen',
    size: { width: 0.7, height: 1.8, depth: 0.7 }, color: '#C9CDD2', material: 'metal', drawers: true,
    parts: [
      { role: 'main', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 1, d: 1 },
      { role: 'dark', x: 0.5, y: 0.68, z: 0.02, w: 0.98, h: 0.01, d: 0.03 },
      { role: 'metal', x: 0.86, y: 0.78, z: 0.01, w: 0.03, h: 0.18, d: 0.03 },
      { role: 'metal', x: 0.86, y: 0.4, z: 0.01, w: 0.03, h: 0.24, d: 0.03 },
    ],
  },
  {
    id: 'vanity', name: 'حوض حمام', category: 'bathroom',
    size: { width: 0.8, height: 0.85, depth: 0.5 }, color: '#E7E3DA', material: 'stone',
    parts: [
      { role: 'main', x: 0.5, y: 0.95, z: 0.5, w: 1, h: 0.08, d: 1 },
      { role: 'white', x: 0.5, y: 0.45, z: 0.5, w: 0.9, h: 0.82, d: 0.9 },
      { role: 'metal', x: 0.5, y: 1.0, z: 0.7, w: 0.1, h: 0.12, d: 0.1, kind: 'cylinder' },
    ],
  },
  {
    id: 'floor-lamp', name: 'أباجورة أرضية', category: 'lighting',
    size: { width: 0.35, height: 1.6, depth: 0.35 }, color: '#EFE6D2', material: 'fabric',
    parts: [
      { role: 'metal', x: 0.5, y: 0.02, z: 0.5, w: 0.5, h: 0.04, d: 0.5, kind: 'cylinder' },
      { role: 'metal', x: 0.5, y: 0.45, z: 0.5, w: 0.05, h: 0.86, d: 0.05, kind: 'cylinder' },
      { role: 'main', x: 0.5, y: 0.88, z: 0.5, w: 1, h: 0.24, d: 1, kind: 'cylinder' },
    ],
  },
  {
    id: 'desk-lamp', name: 'أباجورة مكتب', category: 'lighting',
    size: { width: 0.22, height: 0.45, depth: 0.22 }, color: '#EFE6D2', material: 'metal',
    parts: [
      { role: 'metal', x: 0.5, y: 0.05, z: 0.5, w: 0.7, h: 0.1, d: 0.7, kind: 'cylinder' },
      { role: 'metal', x: 0.5, y: 0.55, z: 0.5, w: 0.12, h: 0.8, d: 0.12, kind: 'cylinder' },
      { role: 'main', x: 0.5, y: 0.88, z: 0.5, w: 1, h: 0.3, d: 1, kind: 'cylinder' },
    ],
  },
  {
    id: 'mirror', name: 'مراية', category: 'decor',
    size: { width: 0.6, height: 1.5, depth: 0.05 }, color: '#CFD8DC', material: 'glass',
    parts: [
      { role: 'wood', x: 0.5, y: 0.5, z: 0.5, w: 1, h: 1, d: 1 },
      { role: 'glass', x: 0.5, y: 0.5, z: 0.7, w: 0.9, h: 0.93, d: 0.2 },
    ],
  },
  {
    id: 'plant', name: 'نبات', category: 'decor',
    size: { width: 0.5, height: 1.1, depth: 0.5 }, color: '#4C7A4A', material: 'rattan',
    parts: [
      { role: 'accent', x: 0.5, y: 0.14, z: 0.5, w: 0.6, h: 0.28, d: 0.6, kind: 'cylinder' },
      { role: 'main', x: 0.5, y: 0.6, z: 0.5, w: 0.9, h: 0.62, d: 0.9, kind: 'cylinder' },
    ],
  },
  {
    id: 'bench', name: 'بنش خارجي', category: 'outdoor',
    size: { width: 1.4, height: 0.85, depth: 0.55 }, color: '#8A5A38', material: 'wood',
    parts: [
      { role: 'main', x: 0.5, y: 0.55, z: 0.5, w: 1, h: 0.08, d: 1 },
      { role: 'main', x: 0.5, y: 0.78, z: 0.1, w: 1, h: 0.36, d: 0.12 },
      ...legs(0.52, 0.07, 0.07),
    ],
  },
]

export const CATALOG_BY_ID = Object.fromEntries(CATALOG.map((c) => [c.id, c])) as Record<string, CatalogItem>

export const CATEGORY_LABEL: Record<FurnitureCategory, string> = {
  bedroom: 'غرف نوم',
  living: 'صالون',
  office: 'مكتب',
  kitchen: 'مطبخ',
  bathroom: 'حمام',
  storage: 'تخزين',
  lighting: 'إضاءة',
  decor: 'ديكور',
  outdoor: 'خارجي',
}

export const CATEGORY_ORDER: FurnitureCategory[] = [
  'bedroom', 'living', 'office', 'storage', 'kitchen', 'bathroom', 'lighting', 'decor', 'outdoor',
]
