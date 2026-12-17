import { isObstacle, obbOf } from './analysis'
import { obbCorners, polygonBounds, pointInPolygon, roomPolygon } from './geometry'
import type { FurnitureInstance, Project, Pt } from './types'

export interface WalkPath {
  from: string
  to: string
  points: Pt[]
  /** narrowest free width the path squeezes through, in meters */
  width: number
  /** where that narrowest point is, so it can be labelled in the scene */
  tightest: Pt
  /** how far you actually walk, in meters */
  length: number
  reachable: boolean
}

/** grid resolution for the walk check, in meters */
const CELL = 0.08
/** the path starts right against a piece, so the first and last bit is not a squeeze */
const SKIP = 0.35

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  let t = l2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / l2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

function inConvex(x: number, z: number, c: Pt[]): boolean {
  let pos = false
  let neg = false
  for (let i = 0; i < c.length; i++) {
    const p = c[i]
    const q = c[(i + 1) % c.length]
    const cr = (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x)
    if (cr > 1e-9) pos = true
    else if (cr < -1e-9) neg = true
    if (pos && neg) return false
  }
  return true
}

/**
 * Can you walk from one piece to another, and how wide is the tightest spot on
 * the way? The floor is rasterised, every free cell gets its distance to the
 * nearest wall or piece, and the path kept is the one with the most room.
 * Everything is computed from the same geometry the 3D scene draws.
 */
export function walkingPath(project: Project, fromId: string, toId: string): WalkPath | null {
  const items = project.design.furniture.filter((f) => !f.hidden && isObstacle(f))
  const from = items.find((f) => f.id === fromId)
  const to = items.find((f) => f.id === toId)
  if (!from || !to || fromId === toId) return null

  const poly = roomPolygon(project.room)
  const b = polygonBounds(poly)
  const cols = Math.max(2, Math.floor((b.maxX - b.minX) / CELL))
  const rows = Math.max(2, Math.floor((b.maxZ - b.minZ) / CELL))
  const N = cols * rows
  const originX = b.minX + CELL / 2
  const originZ = b.minZ + CELL / 2
  const gx = (i: number) => originX + (i % cols) * CELL
  const gz = (i: number) => originZ + Math.floor(i / cols) * CELL

  // every wall edge and every piece outline, as flat segment arrays
  const segs: number[] = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    segs.push(p.x, p.z, q.x, q.z)
  }
  const boxes = items.map((f) => obbCorners(obbOf(f)))
  for (const c of project.room.columns ?? []) {
    boxes.push([
      { x: c.x - c.width / 2, z: c.z - c.depth / 2 },
      { x: c.x + c.width / 2, z: c.z - c.depth / 2 },
      { x: c.x + c.width / 2, z: c.z + c.depth / 2 },
      { x: c.x - c.width / 2, z: c.z + c.depth / 2 },
    ])
  }
  for (const c of boxes) {
    for (let i = 0; i < 4; i++) {
      const p = c[i]
      const q = c[(i + 1) % 4]
      segs.push(p.x, p.z, q.x, q.z)
    }
  }

  const blocked = new Uint8Array(N)
  for (let i = 0; i < N; i++) {
    const x = gx(i)
    const z = gz(i)
    if (!pointInPolygon({ x, z }, poly)) {
      blocked[i] = 1
      continue
    }
    for (const c of boxes) {
      if (inConvex(x, z, c)) {
        blocked[i] = 1
        break
      }
    }
  }

  // free space around each cell, in meters
  const clear = new Float32Array(N)
  let maxClear = 0
  for (let i = 0; i < N; i++) {
    if (blocked[i]) continue
    const x = gx(i)
    const z = gz(i)
    let best = Infinity
    for (let s = 0; s < segs.length; s += 4) {
      const d = segDist(x, z, segs[s], segs[s + 1], segs[s + 2], segs[s + 3])
      if (d < best) best = d
    }
    clear[i] = best
    if (best > maxClear) maxClear = best
  }

  /** the most comfortable standing spot near a piece: the free cell with the most room around it */
  const anchor = (f: FurnitureInstance): number => {
    const R = 1.2
    const i0 = Math.max(0, Math.floor((f.position.x - R - originX) / CELL))
    const i1 = Math.min(cols - 1, Math.ceil((f.position.x + R - originX) / CELL))
    const j0 = Math.max(0, Math.floor((f.position.z - R - originZ) / CELL))
    const j1 = Math.min(rows - 1, Math.ceil((f.position.z + R - originZ) / CELL))
    let bestIdx = -1
    let bestScore = -Infinity
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const idx = j * cols + i
        if (blocked[idx]) continue
        const dx = gx(idx) - f.position.x
        const dz = gz(idx) - f.position.z
        if (dx * dx + dz * dz > R * R) continue
        // prefer room to stand, and among equals the spot closest to the piece
        const score = clear[idx] - Math.hypot(dx, dz) * 0.02
        if (score > bestScore) {
          bestScore = score
          bestIdx = idx
        }
      }
    }
    return bestIdx
  }

  const start = anchor(from)
  const goal = anchor(to)
  const nothing = (): WalkPath => ({
    from: fromId, to: toId, points: [], width: 0,
    tightest: { x: from.position.x, z: from.position.z }, length: 0, reachable: false,
  })
  if (start < 0 || goal < 0 || start === goal) return nothing()

  const NB = [-1, 1, -cols, cols, -cols - 1, -cols + 1, cols - 1, cols + 1]

  /** flood from start over cells that keep at least `t` meters of free space */
  const flood = (t: number, track: boolean): { hit: boolean; parent: Int32Array | null } => {
    const seen = new Uint8Array(N)
    const parent = track ? new Int32Array(N).fill(-1) : null
    const queue = new Int32Array(N)
    let head = 0
    let tail = 0
    queue[tail++] = start
    seen[start] = 1
    while (head < tail) {
      const cur = queue[head++]
      if (cur === goal) return { hit: true, parent }
      const ci = cur % cols
      for (const off of NB) {
        const nx = cur + off
        if (nx < 0 || nx >= N) continue
        if (seen[nx] || blocked[nx]) continue
        if (Math.abs((nx % cols) - ci) > 1) continue
        // the two ends sit right against their pieces, so they are never the squeeze
        if (clear[nx] < t && nx !== goal) continue
        seen[nx] = 1
        if (parent) parent[nx] = cur
        queue[tail++] = nx
      }
    }
    return { hit: false, parent }
  }

  if (!flood(0, false).hit) return nothing()

  // the widest corridor that still gets you across
  let lo = 0
  let hi = maxClear
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (flood(mid, false).hit) lo = mid
    else hi = mid
  }

  const { parent } = flood(Math.max(0, lo - CELL * 0.5), true)
  const cells: number[] = []
  let cur = goal
  let guard = 0
  while (cur >= 0 && guard++ < N) {
    cells.push(cur)
    if (cur === start) break
    cur = parent ? parent[cur] : -1
  }
  cells.reverse()
  if (cells[0] !== start) return nothing()

  const pts: Pt[] = cells.map((i) => ({ x: +gx(i).toFixed(3), z: +gz(i).toFixed(3) }))

  // how far you actually walk, and the tightest spot away from the two pieces
  let total = 0
  const cum: number[] = [0]
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)
    cum.push(total)
  }
  let tightest = pts[0]
  let best = Infinity
  for (let i = 0; i < cells.length; i++) {
    if (cum[i] < SKIP || total - cum[i] < SKIP) continue
    if (clear[cells[i]] < best) {
      best = clear[cells[i]]
      tightest = pts[i]
    }
  }
  if (!isFinite(best)) tightest = pts[Math.floor(pts.length / 2)]
  // the binary search already found the widest corridor that gets across
  const width = lo

  // the two pieces are on top of each other: there is no walk to measure
  if (total < 0.15) return nothing()

  // keep the polyline light: every third point plus the ends
  const thin: Pt[] = []
  for (let i = 0; i < pts.length; i++) {
    if (i === 0 || i === pts.length - 1 || i % 3 === 0) thin.push(pts[i])
  }

  return { from: fromId, to: toId, points: thin, width: width * 2, tightest, length: total, reachable: true }
}
