import type { Opening, Pt, Recess, RoomSpec } from './types'

export const EPS = 1e-6

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

export function polygonArea(poly: Pt[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    a += p.x * q.z - q.x * p.z
  }
  return Math.abs(a) / 2
}

export function polygonPerimeter(poly: Pt[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    s += Math.hypot(q.x - p.x, q.z - p.z)
  }
  return s
}

export function polygonBounds(poly: Pt[]) {
  const xs = poly.map((p) => p.x)
  const zs = poly.map((p) => p.z)
  return {
    minX: Math.min(...xs), maxX: Math.max(...xs),
    minZ: Math.min(...zs), maxZ: Math.max(...zs),
  }
}

/** Ray-casting point in polygon. */
export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z
    const xj = poly[j].x, zj = poly[j].z
    const intersect = zi > p.z !== zj > p.z && p.x < ((xj - xi) * (p.z - zi)) / (zj - zi + EPS) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function polygonCentroid(poly: Pt[]): Pt {
  let a = 0, cx = 0, cz = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const f = p.x * q.z - q.x * p.z
    a += f
    cx += (p.x + q.x) * f
    cz += (p.z + q.z) * f
  }
  if (Math.abs(a) < EPS) return { x: 0, z: 0 }
  a *= 0.5
  return { x: cx / (6 * a), z: cz / (6 * a) }
}

/**
 * The room outline in world coordinates, centred on the origin.
 * Every shape goes through this one function, so the 3D scene, the floor plan
 * thumbnail and the analysis all read the same geometry.
 */
export function roomPolygon(room: RoomSpec): Pt[] {
  const { width: w, depth: d } = room
  let pts: Pt[]
  if (room.shape === 'lshape') {
    const nw = Math.min(Math.max(room.notch.width, 0.2), w - 0.2)
    const nd = Math.min(Math.max(room.notch.depth, 0.2), d - 0.2)
    pts = [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: d - nd },
      { x: w - nw, z: d - nd },
      { x: w - nw, z: d },
      { x: 0, z: d },
    ]
  } else if (room.shape === 'polygon' && room.polygon.length >= 3) {
    pts = room.polygon.map((p) => ({ x: p.x, z: p.z }))
  } else {
    pts = [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: d },
      { x: 0, z: d },
    ]
  }
  const b = polygonBounds(pts)
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minZ + b.maxZ) / 2
  return pts.map((p) => ({ x: +(p.x - cx).toFixed(6), z: +(p.z - cz).toFixed(6) }))
}

export interface Wall {
  index: number
  a: Pt
  b: Pt
  length: number
  dir: Pt
  /** inward-facing normal (points towards the room centroid) */
  normal: Pt
  /** three.js rotation.y for a box whose local X runs along the wall */
  rotY: number
}

export function wallsOf(poly: Pt[]): Wall[] {
  const c = polygonCentroid(poly)
  return poly.map((a, index) => {
    const b = poly[(index + 1) % poly.length]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    const dir = { x: dx / (length || 1), z: dz / (length || 1) }
    let normal = { x: -dir.z, z: dir.x }
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
    if ((c.x - mid.x) * normal.x + (c.z - mid.z) * normal.z < 0) normal = { x: -normal.x, z: -normal.z }
    return { index, a, b, length, dir, normal, rotY: -Math.atan2(dz, dx) }
  })
}

/** The ceiling height above a point: flat, or sloping down from one side. */
export function ceilingHeightAt(room: RoomSpec, poly: Pt[], p: Pt): number {
  const c = room.ceiling
  if (!c || !c.slope) return room.height
  const b = polygonBounds(poly)
  if (c.axis === 'z') {
    const span = Math.max(0.01, b.maxZ - b.minZ)
    return room.height - c.slope * ((p.z - b.minZ) / span)
  }
  const span = Math.max(0.01, b.maxX - b.minX)
  return room.height - c.slope * ((p.x - b.minX) / span)
}

export interface WallPanel {
  key: string
  wallIndex: number
  openingId?: string
  cx: number
  cy: number
  cz: number
  w: number
  h: number
  t: number
  rotY: number
}

/**
 * Splits every wall into solid boxes around its openings.
 * A door leaves a gap from the floor up; a window leaves a gap with a sill
 * below it and a lintel above it. No CSG needed, and the geometry stays exact.
 */
export function wallPanels(room: RoomSpec, poly: Pt[]): WallPanel[] {
  const walls = wallsOf(poly)
  const t = room.wallThickness
  const H = room.height
  const panels: WallPanel[] = []

  for (const wall of walls) {
    // a sloping ceiling lowers the wall it drops towards
    const Hw = Math.min(ceilingHeightAt(room, poly, wall.a), ceilingHeightAt(room, poly, wall.b))
    // a recess is a hole in the wall too, but it opens into a pocket rather than a frame
    const list = [
      ...room.openings.filter((o) => o.wallIndex === wall.index),
      ...(room.recesses ?? []).filter((r) => r.wallIndex === wall.index),
    ]
      .slice()
      .sort((a, b) => a.offset - b.offset)

    const place = (from: number, to: number, y0: number, y1: number, key: string, openingId?: string) => {
      const len = to - from
      const h = y1 - y0
      if (len <= 0.001 || h <= 0.001) return
      const mid = from + len / 2
      panels.push({
        key,
        wallIndex: wall.index,
        openingId,
        cx: wall.a.x + wall.dir.x * mid,
        cy: y0 + h / 2,
        cz: wall.a.z + wall.dir.z * mid,
        w: len,
        h,
        t,
        rotY: wall.rotY,
      })
    }

    let cursor = 0
    for (const o of list) {
      const start = Math.min(Math.max(o.offset, 0), wall.length)
      const end = Math.min(start + o.width, wall.length)
      place(cursor, start, 0, Hw, `w${wall.index}-${cursor.toFixed(2)}`)
      const top = Math.min(o.sill + o.height, Hw)
      if (o.sill > 0.001) place(start, end, 0, o.sill, `w${wall.index}-${o.id}-below`, o.id)
      if (top < Hw - 0.001) place(start, end, top, Hw, `w${wall.index}-${o.id}-above`, o.id)
      cursor = end
    }
    place(cursor, wall.length, 0, Hw, `w${wall.index}-end`)
  }
  return panels
}

/**
 * A niche in a wall. It is a pocket behind the wall plane, so the room outline
 * and the wall numbering stay exactly as they were and no opening moves.
 */
export function recessFrame(room: RoomSpec, poly: Pt[], r: Recess) {
  const wall = wallsOf(poly)[r.wallIndex]
  if (!wall) return null
  const mid = r.offset + r.width / 2
  // local +z after rotY is (-dir.z, dir.x); -1 means the pocket must go the other way
  const zIn = Math.sign(-wall.dir.z * wall.normal.x + wall.dir.x * wall.normal.z) || 1
  return {
    wall,
    cx: wall.a.x + wall.dir.x * mid,
    cz: wall.a.z + wall.dir.z * mid,
    rotY: wall.rotY,
    out: -zIn,
    width: r.width,
    depth: r.depth,
    sill: r.sill,
    height: r.height,
  }
}

export function openingFrame(room: RoomSpec, poly: Pt[], o: Opening) {
  const wall = wallsOf(poly)[o.wallIndex]
  if (!wall) return null
  const mid = o.offset + o.width / 2
  return {
    wall,
    cx: wall.a.x + wall.dir.x * mid,
    cz: wall.a.z + wall.dir.z * mid,
    rotY: wall.rotY,
    y: o.sill + o.height / 2,
  }
}

/** Oriented rectangle used by the collision / clearance engine. */
export interface Obb {
  cx: number
  cz: number
  hw: number
  hd: number
  rot: number
}

export function obbAxes(o: Obb): { u: Pt; v: Pt } {
  const c = Math.cos(o.rot)
  const s = Math.sin(o.rot)
  return { u: { x: c, z: -s }, v: { x: s, z: c } }
}

/** A column as an oriented box, so it can take part in the collision checks. */
export function columnObb(c: { x: number; z: number; width: number; depth: number }): Obb {
  return { cx: c.x, cz: c.z, hw: c.width / 2, hd: c.depth / 2, rot: 0 }
}

export function obbCorners(o: Obb): Pt[] {
  const { u, v } = obbAxes(o)
  const out: Pt[] = []
  for (const [su, sv] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
    out.push({
      x: o.cx + u.x * o.hw * su + v.x * o.hd * sv,
      z: o.cz + u.z * o.hw * su + v.z * o.hd * sv,
    })
  }
  return out
}

export function obbOverlap(a: Obb, b: Obb): boolean {
  const axesA = obbAxes(a)
  const axesB = obbAxes(b)
  const axes = [axesA.u, axesA.v, axesB.u, axesB.v]
  for (const ax of axes) {
    const proj = (o: Obb) => {
      const { u, v } = obbAxes(o)
      const r = Math.abs(u.x * ax.x + u.z * ax.z) * o.hw + Math.abs(v.x * ax.x + v.z * ax.z) * o.hd
      const c = o.cx * ax.x + o.cz * ax.z
      return [c - r, c + r] as const
    }
    const [aMin, aMax] = proj(a)
    const [bMin, bMax] = proj(b)
    if (aMax < bMin + EPS || bMax < aMin + EPS) return false
  }
  return true
}

export function obbDistance(a: Obb, b: Obb): number {
  const axesA = obbAxes(a)
  const axesB = obbAxes(b)
  const axes = [axesA.u, axesA.v, axesB.u, axesB.v]
  let best = 0
  for (const ax of axes) {
    const proj = (o: Obb) => {
      const { u, v } = obbAxes(o)
      const r = Math.abs(u.x * ax.x + u.z * ax.z) * o.hw + Math.abs(v.x * ax.x + v.z * ax.z) * o.hd
      const c = o.cx * ax.x + o.cz * ax.z
      return [c - r, c + r] as const
    }
    const [aMin, aMax] = proj(a)
    const [bMin, bMax] = proj(b)
    // the separating axis carries the real gap; other axes give a negative
    // overlap, so the distance is the largest of the four
    best = Math.max(best, Math.max(aMin - bMax, bMin - aMax))
  }
  return best
}

export function defaultRoom(): RoomSpec {
  return {
    shape: 'rect',
    width: 4,
    depth: 4.5,
    height: 2.8,
    notch: { width: 1.6, depth: 1.6 },
    polygon: [
      { x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 2.6, z: 3 },
      { x: 2.6, z: 4.5 }, { x: 0, z: 4.5 },
    ],
    wallThickness: 0.12,
    openings: [],
  }
}

export interface RoomIssue { level: 'error' | 'warn'; message: string; field?: string }

/** Catches impossible or inconsistent room dimensions before they reach the editor. */
export function validateRoom(room: RoomSpec, poly: Pt[]): RoomIssue[] {
  const issues: RoomIssue[] = []
  const area = polygonArea(poly)
  if (!(room.width > 0) || !(room.depth > 0)) {
    issues.push({ level: 'error', message: 'الطول والعرض لازم يكونوا أكبر من صفر', field: 'width' })
  }
  if (room.height < 1.8 || room.height > 6) {
    issues.push({ level: 'error', message: 'ارتفاع الأوضة لازم يكون بين 1.8 و 6 متر', field: 'height' })
  }
  if (area < 2) issues.push({ level: 'error', message: 'مساحة الأوضة صغيرة جدًا (أقل من 2 م²)' })
  if (room.shape === 'polygon' && room.polygon.length < 3) {
    issues.push({ level: 'error', message: 'المضلع محتاج 3 نقاط على الأقل', field: 'polygon' })
  }
  if (room.shape === 'lshape' && (room.notch.width >= room.width || room.notch.depth >= room.depth)) {
    issues.push({ level: 'error', message: 'القطع في الأوضة L لازم يكون أصغر من الأبعاد', field: 'notch' })
  }
  if (room.wallThickness < 0.05 || room.wallThickness > 0.5) {
    issues.push({ level: 'warn', message: 'سُمك الحيطة غير معتاد (المعتاد 10–25 سم)', field: 'wallThickness' })
  }

  const walls = wallsOf(poly)
  for (const o of room.openings) {
    const wall = walls[o.wallIndex]
    if (!wall) {
      issues.push({ level: 'error', message: 'باب أو شباك مش مربوط بحيطة موجودة' })
      continue
    }
    const label = o.type === 'door' ? 'الباب' : 'الشباك'
    if (o.width < 0.4) issues.push({ level: 'error', message: `${label} عرضه أقل من 40 سم` })
    if (o.offset < -EPS || o.offset + o.width > wall.length + 0.001) {
      issues.push({ level: 'error', message: `${label} خارج طول الحيطة` })
    }
    if (o.sill + o.height > room.height + 0.001) {
      issues.push({ level: 'error', message: `${label} أطول من ارتفاع الأوضة` })
    }
  }
  const doors = room.openings.filter((o) => o.type === 'door')
  if (doors.length === 0) issues.push({ level: 'warn', message: 'مفيش باب في الأوضة — تقدر تضيفه من المحرر' })

  // two openings on the same wall may not overlap
  const byWall = new Map<number, Opening[]>()
  for (const o of room.openings) {
    const list = byWall.get(o.wallIndex) ?? []
    list.push(o)
    byWall.set(o.wallIndex, list)
  }
  for (const [wallIndex, list] of byWall) {
    const sorted = list.slice().sort((a, b) => a.offset - b.offset)
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].offset < sorted[i - 1].offset + sorted[i - 1].width - 0.001) {
        issues.push({ level: 'error', message: `فيه فتحتين فوق بعض على حيطة ${wallIndex + 1}` })
      }
    }
  }
  return issues
}

export function fmtLen(m: number): string {
  if (!isFinite(m)) return '—'
  return m >= 1 ? `${m.toFixed(2)} م` : `${Math.round(m * 100)} سم`
}

export function fmtArea(m2: number): string {
  return `${m2.toFixed(2)} م²`
}

/**
 * The triangular piece of wall between the flat top of the panels and the
 * sloping ceiling. Empty when the ceiling is flat.
 */
export function wallGables(room: RoomSpec, poly: Pt[]): { key: string; tri: [number, number, number][] }[] {
  const c = room.ceiling
  if (!c || !c.slope) return []
  const out: { key: string; tri: [number, number, number][] }[] = []
  for (const w of wallsOf(poly)) {
    const h1 = ceilingHeightAt(room, poly, w.a)
    const h2 = ceilingHeightAt(room, poly, w.b)
    const hmin = Math.min(h1, h2)
    if (Math.abs(h1 - h2) < 0.001) continue
    const low = h1 < h2 ? w.a : w.b
    const high = h1 < h2 ? w.b : w.a
    const hiH = Math.max(h1, h2)
    out.push({
      key: `gable-${w.index}`,
      tri: [
        [low.x, hmin, low.z],
        [high.x, hmin, high.z],
        [high.x, hiH, high.z],
      ],
    })
  }
  return out
}

/**
 * Put a piece on a wall face: it slides along the wall (`along`, meters from
 * the wall's start) and hangs at `height` above the floor, with its back on the
 * wall and its front into the room.
 */
export function placeOnWall(
  item: { position: Pt; size: { width: number; depth: number } },
  room: RoomSpec,
  along?: number,
  height?: number,
): { position: { x: number; y: number; z: number }; rotationY: number; wallIndex: number } {
  const poly = roomPolygon(room)
  const walls = wallsOf(poly)
  let best = walls[0]
  let bestD = Infinity
  for (const w of walls) {
    const d = Math.min(
      pointSegmentDistance(item.position, w.a, w.b),
      Math.abs(w.length),
    )
    if (d < bestD) { bestD = d; best = w }
  }
  const halfW = item.size.width / 2
  const maxT = Math.max(halfW, best.length - halfW)
  const t = Math.min(Math.max(halfW, along ?? best.length / 2), maxT)
  const offset = (room.wallThickness ?? 0.12) / 2 + item.size.depth / 2
  return {
    position: {
      x: +(best.a.x + best.dir.x * t + best.normal.x * offset).toFixed(3),
      y: +(height ?? 1.2).toFixed(3),
      z: +(best.a.z + best.dir.z * t + best.normal.z * offset).toFixed(3),
    },
    rotationY: Math.atan2(-best.normal.x, -best.normal.z),
    wallIndex: best.index,
  }
}

function pointSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const l2 = dx * dx + dz * dz
  if (l2 === 0) return Math.hypot(p.x - a.x, p.z - a.z)
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t))
}

/**
 * Keep a piece inside the room. Its rotated footprint is boxed by the
 * axis-aligned extents of that rotation, so a box that fits inside the outline
 * cannot let a corner poke through a wall. Rooms with a cut-out (L-shape, or a
 * drawn polygon) pull the piece back towards the middle until it fits.
 */
export function clampFootprint(
  room: RoomSpec,
  size: { width: number; depth: number },
  rotationY: number,
  p: Pt,
): Pt {
  const poly = roomPolygon(room)
  const b = polygonBounds(poly)
  const c = Math.abs(Math.cos(rotationY))
  const s = Math.abs(Math.sin(rotationY))
  const hx = (c * size.width + s * size.depth) / 2
  const hz = (s * size.width + c * size.depth) / 2
  const e = 0.002
  const fits = (x: number, z: number) => [
    { x: x - hx + e, z: z - hz + e },
    { x: x + hx - e, z: z - hz + e },
    { x: x + hx - e, z: z + hz - e },
    { x: x - hx + e, z: z + hz - e },
  ].every((q) => pointInPolygon(q, poly))

  const loX = b.minX + hx
  const hiX = b.maxX - hx
  const loZ = b.minZ + hz
  const hiZ = b.maxZ - hz
  const x = loX > hiX ? (b.minX + b.maxX) / 2 : Math.min(Math.max(p.x, loX), hiX)
  const z = loZ > hiZ ? (b.minZ + b.maxZ) / 2 : Math.min(Math.max(p.z, loZ), hiZ)
  if (fits(x, z)) return { x: +x.toFixed(3), z: +z.toFixed(3) }

  const mid = polygonCentroid(poly)
  for (let i = 1; i <= 60; i++) {
    const k = i / 60
    const tx = x + (mid.x - x) * k
    const tz = z + (mid.z - z) * k
    if (fits(tx, tz)) return { x: +tx.toFixed(3), z: +tz.toFixed(3) }
  }
  return { x: +mid.x.toFixed(3), z: +mid.z.toFixed(3) }
}
