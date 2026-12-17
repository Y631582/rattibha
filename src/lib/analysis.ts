import { CATALOG_BY_ID } from './catalog'
import {
  obbCorners, obbDistance, obbOverlap, pointInPolygon, polygonArea,
  roomPolygon, wallsOf, type Obb,
} from './geometry'
import type { DesignState, FurnitureInstance, Project } from './types'

export interface Finding {
  id: string
  level: 'error' | 'warn' | 'ok'
  title: string
  detail?: string
}

export interface Analysis {
  floorArea: number
  volume: number
  wallArea: number
  footprint: number
  freeArea: number
  utilization: number
  collisions: { a: string; b: string }[]
  outside: string[]
  doorBlocks: { door: string; item: string }[]
  minGap: number
  findings: Finding[]
}

export function isObstacle(f: FurnitureInstance): boolean {
  const cat = CATALOG_BY_ID[f.catalogId]
  return cat ? cat.obstacle !== false : true
}

export function obbOf(f: FurnitureInstance): Obb {
  return { cx: f.position.x, cz: f.position.z, hw: f.size.width / 2, hd: f.size.depth / 2, rot: f.rotationY }
}

export function analyze(project: Project, design?: DesignState): Analysis {
  const d = design ?? project.design
  const poly = roomPolygon(project.room)
  const walls = wallsOf(poly)
  const H = project.room.height
  const floorArea = polygonArea(poly)

  const openingsArea = project.room.openings.reduce((s, o) => s + o.width * o.height, 0)
  const wallArea = walls.reduce((s, w) => s + w.length * H, 0) - openingsArea

  const items = d.furniture.filter((f) => !f.hidden && isObstacle(f))
  const footprint = items.reduce((s, f) => s + f.size.width * f.size.depth, 0)
  const freeArea = Math.max(0, floorArea - footprint)
  const utilization = floorArea > 0 ? (footprint / floorArea) * 100 : 0

  const collisions: { a: string; b: string }[] = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (obbOverlap(obbOf(items[i]), obbOf(items[j]))) {
        collisions.push({ a: items[i].id, b: items[j].id })
      }
    }
  }

  const outside: string[] = []
  for (const f of items) {
    const corners = obbCorners(obbOf(f))
    const out = corners.some((c) => !pointInPolygon(c, poly))
    if (out) outside.push(f.id)
  }

  // door swing zone: 90 cm deep, as wide as the door, inside the room
  const doorBlocks: { door: string; item: string }[] = []
  for (const o of project.room.openings) {
    if (o.type !== 'door') continue
    const wall = walls[o.wallIndex]
    if (!wall) continue
    const mid = o.offset + o.width / 2
    const cx = wall.a.x + wall.dir.x * mid + wall.normal.x * 0.45
    const cz = wall.a.z + wall.dir.z * mid + wall.normal.z * 0.45
    const zone: Obb = { cx, cz, hw: o.width / 2, hd: 0.45, rot: wall.rotY }
    for (const f of items) {
      if (obbOverlap(zone, obbOf(f))) doorBlocks.push({ door: o.id, item: f.id })
    }
  }

  let minGap = Infinity
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      minGap = Math.min(minGap, obbDistance(obbOf(items[i]), obbOf(items[j])))
    }
  }

  const nameOf = (id: string) => d.furniture.find((f) => f.id === id)?.name ?? 'قطعة'
  const findings: Finding[] = []

  for (const c of collisions) {
    findings.push({
      id: `col-${c.a}-${c.b}`, level: 'error',
      title: 'قطعتين فوق بعض',
      detail: `«${nameOf(c.a)}» و«${nameOf(c.b)}» متداخلين. لازم تفصل بينهم شوية.`,
    })
  }
  for (const id of outside) {
    findings.push({
      id: `out-${id}`, level: 'error',
      title: 'قطعة خارج الأوضة',
      detail: `«${nameOf(id)}» طالعة برّه حدود الأوضة.`,
    })
  }
  for (const b of doorBlocks) {
    findings.push({
      id: `door-${b.door}-${b.item}`, level: 'error',
      title: 'الباب مش هيفتح',
      detail: `«${nameOf(b.item)}» واقف في مساحة فتح الباب.`,
    })
  }
  if (items.length > 1 && minGap < 0.5 && minGap < Infinity) {
    findings.push({
      id: 'walk', level: 'warn',
      title: 'مساحة المرور ضيقة',
      detail: `أقرب مسافة بين قطعتين ${Math.round(minGap * 100)} سم. الأفضل 60 سم على الأقل للمرور.`,
    })
  }
  if (utilization > 65) {
    findings.push({
      id: 'dense', level: 'warn',
      title: 'الأوضة مليانة',
      detail: `الأثاث واخد ${utilization.toFixed(0)}% من مساحة الأرض. سيب مساحة أوسع للحركة.`,
    })
  }
  if (project.room.openings.length === 0) {
    findings.push({ id: 'no-openings', level: 'warn', title: 'مفيش أبواب أو شبابيك', detail: 'ضيفهم من تاب الحيطة عشان التحليل يبقى دقيق.' })
  }
  if (findings.length === 0) {
    findings.push({ id: 'ok', level: 'ok', title: 'الترتيب سليم', detail: 'مفيش تداخل، ولا حاجة خارج الأوضة، والباب بيفتح.' })
  }

  return {
    floorArea, volume: floorArea * H, wallArea, footprint, freeArea, utilization,
    collisions, outside, doorBlocks,
    minGap: minGap === Infinity ? 0 : minGap,
    findings,
  }
}
