import { CATALOG_BY_ID } from './catalog'
import {
  columnObb, obbCorners, obbDistance, obbOverlap, pointInPolygon, polygonArea,
  roomPolygon, wallsOf, type Obb, type Wall,
} from './geometry'
import type { ClearanceRules, DesignState, FurnitureInstance, Project, Pt } from './types'

export const DEFAULT_RULES: ClearanceRules = { walkway: 0.6, door: 0.9, drawer: 0.55 }

export function rulesOf(design?: DesignState): ClearanceRules {
  return { ...DEFAULT_RULES, ...(design?.rules ?? {}) }
}

export interface Finding {
  id: string
  level: 'error' | 'warn' | 'ok'
  title: string
  detail?: string
}

/** One row of the per-wall clearance table. */
export interface WallReadout {
  wallIndex: number
  length: number
  doors: number
  windows: number
  /** pieces standing on this wall's frontage (within 35 cm of it) */
  pieces: string[]
  /** wall length covered by those pieces, in meters */
  occupied: number
  /** wall length left free, in meters */
  free: number
  /** gap from the closest piece to this wall, in meters (Infinity when the wall is empty) */
  nearest: number
  /** a door on this wall has its opening blocked by a piece */
  doorBlocked: boolean
}

export interface Analysis {
  walls: WallReadout[]
  floorArea: number
  volume: number
  wallArea: number
  footprint: number
  freeArea: number
  utilization: number
  collisions: { a: string; b: string }[]
  outside: string[]
  doorBlocks: { door: string; item: string }[]
  drawerBlocks: { item: string; blocker: string }[]
  drawerWalls: string[]
  /** pieces standing inside a structural column */
  columnHits: { column: string; item: string }[]
  /** distance from each item's box to the nearest wall, in meters */
  wallGaps: Record<string, number>
  minGap: number
  rules: ClearanceRules
  findings: Finding[]
}

export function isObstacle(f: FurnitureInstance): boolean {
  // something hanging on a wall does not block the floor
  if (f.mount === 'wall') return false
  const cat = CATALOG_BY_ID[f.catalogId]
  return cat ? cat.obstacle !== false : true
}

export function obbOf(f: FurnitureInstance): Obb {
  return { cx: f.position.x, cz: f.position.z, hw: f.size.width / 2, hd: f.size.depth / 2, rot: f.rotationY }
}

/** The rectangle an open drawer or door needs in front of a piece. */
export function drawerZone(f: FurnitureInstance, depth: number): Obb {
  const c = Math.cos(f.rotationY)
  const s = Math.sin(f.rotationY)
  // local -Z is the front face for every catalogue piece with drawers
  const fx = -s
  const fz = -c
  const offset = f.size.depth / 2 + depth / 2
  return {
    cx: f.position.x + fx * offset,
    cz: f.position.z + fz * offset,
    hw: f.size.width / 2,
    hd: depth / 2,
    rot: f.rotationY,
  }
}

function pointSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len2 = dx * dx + dz * dz
  if (len2 === 0) return Math.hypot(p.x - a.x, p.z - a.z)
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t))
}

function boxToWalls(f: FurnitureInstance, walls: Wall[]): number {
  const corners = obbCorners(obbOf(f))
  let best = Infinity
  for (const p of corners) {
    for (const w of walls) best = Math.min(best, pointSegmentDistance(p, w.a, w.b))
  }
  return best
}

export function analyze(project: Project, design?: DesignState): Analysis {
  const d = design ?? project.design
  const rules = rulesOf(d)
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
  const wallGaps: Record<string, number> = {}
  for (const f of items) {
    const corners = obbCorners(obbOf(f))
    // A piece standing flush against a wall has its corners exactly on the
    // boundary line, and a point-in-polygon test reads that as outside. Pull
    // the corners in 2 mm towards the centre so touching a wall is not the
    // same as leaving the room.
    const inset = corners.map((c) => {
      const dx = c.x - f.position.x
      const dz = c.z - f.position.z
      const len = Math.hypot(dx, dz) || 1
      const k = Math.max(0, (len - 0.002) / len)
      return { x: f.position.x + dx * k, z: f.position.z + dz * k }
    })
    if (inset.some((c) => !pointInPolygon(c, poly))) outside.push(f.id)
    wallGaps[f.id] = boxToWalls(f, walls)
  }

  // door swing zone, depth from the rules
  const doorBlocks: { door: string; item: string }[] = []
  for (const o of project.room.openings) {
    if (o.type !== 'door') continue
    const wall = walls[o.wallIndex]
    if (!wall) continue
    const mid = o.offset + o.width / 2
    const cx = wall.a.x + wall.dir.x * mid + wall.normal.x * (rules.door / 2)
    const cz = wall.a.z + wall.dir.z * mid + wall.normal.z * (rules.door / 2)
    const zone: Obb = { cx, cz, hw: o.width / 2, hd: rules.door / 2, rot: wall.rotY }
    for (const f of items) {
      if (obbOverlap(zone, obbOf(f))) doorBlocks.push({ door: o.id, item: f.id })
    }
  }

  // drawer / door-front clearance on furniture that opens
  const drawerBlocks: { item: string; blocker: string }[] = []
  const drawerWalls: string[] = []
  for (const f of items) {
    const cat = CATALOG_BY_ID[f.catalogId]
    if (!cat?.drawers) continue
    const zone = drawerZone(f, rules.drawer)
    // same 2 mm inset as the footprint test: a drawer zone whose far edge runs
    // exactly along a wall is not blocked by that wall
    const corners = obbCorners(zone).map((c) => {
      const dx = c.x - zone.cx
      const dz = c.z - zone.cz
      const len = Math.hypot(dx, dz) || 1
      const k = Math.max(0, (len - 0.002) / len)
      return { x: zone.cx + dx * k, z: zone.cz + dz * k }
    })
    if (corners.some((c) => !pointInPolygon(c, poly))) drawerWalls.push(f.id)
    for (const g of items) {
      if (g.id === f.id) continue
      if (obbOverlap(zone, obbOf(g))) drawerBlocks.push({ item: f.id, blocker: g.id })
    }
  }

  const columns = project.room.columns ?? []
  const columnHits: { column: string; item: string }[] = []
  for (const c of columns) {
    for (const f of items) {
      if (obbOverlap(columnObb(c), obbOf(f))) columnHits.push({ column: c.id, item: f.id })
    }
  }

  // a niche cut into a wall has to stay inside that wall and off any opening on it
  const recessWarnings: { id: string; level: 'warn'; title: string; detail: string }[] = []
  for (const r of project.room.recesses ?? []) {
    const w = walls[r.wallIndex]
    if (!w) continue
    if (r.offset < -0.001 || r.offset + r.width > w.length + 0.001) {
      recessWarnings.push({
        id: `rec-out-${r.id}`, level: 'warn', title: 'فجوة برّه الحيطة',
        detail: `فجوة في حيطة ${r.wallIndex + 1} معدّية آخر الحيطة. صغّر عرضها أو حرّكها لجوه.`,
      })
    }
    const clash = project.room.openings.find(
      (o) => o.wallIndex === r.wallIndex && o.offset < r.offset + r.width - 0.001 && r.offset < o.offset + o.width - 0.001,
    )
    if (clash) {
      recessWarnings.push({
        id: `rec-clash-${r.id}`, level: 'warn', title: 'فجوة فوق فتحة',
        detail: `فجوة في حيطة ${r.wallIndex + 1} واقعة فوق ${clash.type === 'door' ? 'الباب' : 'الشباك'} على نفس الحيطة.`,
      })
    }
  }

  // wall by wall: what stands on it, how much of it is used, how much is free
  const wallReadout: WallReadout[] = walls.map((w) => {
    const pieces: string[] = []
    const spans: [number, number][] = []
    let nearest = Infinity
    for (const f of items) {
      const corners = obbCorners(obbOf(f))
      let dmin = Infinity
      for (const p of corners) dmin = Math.min(dmin, pointSegmentDistance(p, w.a, w.b))
      nearest = Math.min(nearest, dmin)
      if (dmin > 0.35) continue
      pieces.push(f.id)
      let t0 = Infinity
      let t1 = -Infinity
      for (const p of corners) {
        const t = (p.x - w.a.x) * w.dir.x + (p.z - w.a.z) * w.dir.z
        t0 = Math.min(t0, t)
        t1 = Math.max(t1, t)
      }
      const from = Math.max(0, t0)
      const to = Math.min(w.length, t1)
      if (to > from) spans.push([from, to])
    }
    spans.sort((x, y) => x[0] - y[0])
    let occupied = 0
    let end = -1
    for (const [a, b] of spans) {
      if (end < 0) {
        occupied += b - a
        end = b
      } else if (a <= end) {
        if (b > end) {
          occupied += b - end
          end = b
        }
      } else {
        occupied += b - a
        end = b
      }
    }
    const here = project.room.openings.filter((o) => o.wallIndex === w.index)
    return {
      wallIndex: w.index,
      length: w.length,
      doors: here.filter((o) => o.type === 'door').length,
      windows: here.filter((o) => o.type === 'window').length,
      pieces,
      occupied,
      free: Math.max(0, w.length - occupied),
      nearest,
      doorBlocked: doorBlocks.some((b) => here.some((o) => o.id === b.door)),
    }
  })

  let minGap = Infinity
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      minGap = Math.min(minGap, obbDistance(obbOf(items[i]), obbOf(items[j])))
    }
  }

  // a chair tucked at a desk is one working spot, not a blocked walkway, so the
  // walkway rule measures the gaps between everything else
  let walkGap = Infinity
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]
      const chairDesk = (a.catalogId === 'chair' && b.catalogId === 'desk') || (a.catalogId === 'desk' && b.catalogId === 'chair')
      if (chairDesk) continue
      walkGap = Math.min(walkGap, obbDistance(obbOf(a), obbOf(b)))
    }
  }

  const nameOf = (id: string) => d.furniture.find((f) => f.id === id)?.name ?? 'قطعة'
  const findings: Finding[] = [...recessWarnings]

  for (const c of collisions) {
    findings.push({
      id: `col-${c.a}-${c.b}`, level: 'error',
      title: 'قطعتين فوق بعض',
      detail: `«${nameOf(c.a)}» و«${nameOf(c.b)}» متداخلين. لازم تفصل بينهم شوية.`,
    })
  }
  for (const hit of columnHits) {
    findings.push({
      id: `col-${hit.column}-${hit.item}`, level: 'error',
      title: 'قطعة جوه عمود',
      detail: `«${nameOf(hit.item)}» واقف في مكان عمود في الأوضة. حرّكه بعيد عن العمود.`,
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
      detail: `«${nameOf(b.item)}» واقف في مساحة فتح الباب (${Math.round(rules.door * 100)} سم).`,
    })
  }
  for (const b of drawerBlocks) {
    findings.push({
      id: `drawer-${b.item}-${b.blocker}`, level: 'error',
      title: 'الأدراج مش هتفتح',
      detail: `«${nameOf(b.item)}» محتاج ${Math.round(rules.drawer * 100)} سم قدامه، و«${nameOf(b.blocker)}» واقف في المسافة دي.`,
    })
  }
  for (const id of drawerWalls) {
    findings.push({
      id: `drawer-wall-${id}`, level: 'error',
      title: 'الأدراج هتخبط في الحيطة',
      detail: `«${nameOf(id)}» قريب جدًا من الحيطة، ومحتاج ${Math.round(rules.drawer * 100)} سم قدامه عشان يفتح.`,
    })
  }
  if (items.length > 1 && walkGap < rules.walkway && walkGap < Infinity) {
    findings.push({
      id: 'walk', level: 'warn',
      title: 'مساحة المرور ضيقة',
      detail: `أقرب مسافة للحركة بين قطعتين ${Math.round(walkGap * 100)} سم، والقاعدة بتاعتك ${Math.round(rules.walkway * 100)} سم.`,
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
    findings.push({ id: 'ok', level: 'ok', title: 'الترتيب سليم', detail: 'مفيش تداخل، ولا حاجة خارج الأوضة، والباب والأدراج بيفتحوا.' })
  }

  return {
    walls: wallReadout,
    // a sloping ceiling takes away a wedge half the depth of the slope
    floorArea, volume: floorArea * Math.max(0, H - (project.room.ceiling?.slope ?? 0) / 2), wallArea, footprint, freeArea, utilization,
    collisions, outside, doorBlocks, drawerBlocks, drawerWalls, columnHits, wallGaps,
    minGap: minGap === Infinity ? 0 : minGap,
    rules, findings,
  }
}
