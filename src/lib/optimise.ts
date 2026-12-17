import { analyze, type Analysis } from './analysis'
import { roomPolygon, wallsOf } from './geometry'
import type { FurnitureInstance, Project } from './types'

/**
 * A greedy arrangement search. It only ever scores a candidate with the same
 * analysis the engineering panel runs, so an arrangement is "better" only
 * because the engine says it has fewer real problems. Nothing is invented.
 */
export interface Move {
  id: string
  name: string
  from: { x: number; z: number }
  to: { x: number; z: number }
}

export interface OptimiseResult {
  furniture: FurnitureInstance[]
  moves: Move[]
  before: number
  after: number
  minGapBefore: number
  minGapAfter: number
}

const problems = (a: Analysis) =>
  a.outside.length + a.collisions.length + a.doorBlocks.length + a.drawerBlocks.length +
  a.columnHits.length + a.drawerWalls.length

/** lower is better: real problems first, then walking clearance, then free floor */
const score = (a: Analysis) => problems(a) * 1000 - Math.min(a.minGap, 1.5) * 100 + a.freeArea * 0.001

interface Candidate { x: number; z: number; rotationY: number }

function candidates(project: Project, item: FurnitureInstance): Candidate[] {
  const poly = roomPolygon(project.room)
  const walls = wallsOf(poly)
  const out: Candidate[] = [{ x: item.position.x, z: item.position.z, rotationY: item.rotationY }]
  const step = 0.25
  for (const wall of walls) {
    if (wall.length < item.size.width + 0.05) continue
    const off = item.size.depth / 2 + project.room.wallThickness / 2 + 0.02
    for (let t = item.size.width / 2; t <= wall.length - item.size.width / 2; t += step) {
      // skip spots that would sit on a door or a window
      const onOpening = project.room.openings.some((o) =>
        o.wallIndex === wall.index &&
        t + item.size.width / 2 > o.offset - 0.05 &&
        t - item.size.width / 2 < o.offset + o.width + 0.05)
      if (onOpening) continue
      const x = +(wall.a.x + wall.dir.x * t + wall.normal.x * off).toFixed(3)
      const z = +(wall.a.z + wall.dir.z * t + wall.normal.z * off).toFixed(3)
      // both ways round: a piece whose drawers face the wall is worse than one facing the room
      out.push({ x, z, rotationY: +wall.rotY.toFixed(4) })
      out.push({ x, z, rotationY: +(wall.rotY + Math.PI).toFixed(4) })
    }
  }
  return out
}

export function optimiseLayout(project: Project): OptimiseResult {
  const start = analyze(project)
  const before = problems(start)
  const minGapBefore = start.minGap
  let furniture = project.design.furniture.map((f) => ({ ...f }))
  const moved = new Set<string>()

  // pieces that are actually involved in a problem get attention first
  const involved = new Set<string>()
  start.outside.forEach((id) => involved.add(id))
  start.collisions.forEach((c) => { involved.add(c.a); involved.add(c.b) })
  start.doorBlocks.forEach((d) => involved.add(d.item))
  start.drawerBlocks.forEach((d) => { involved.add(d.item); involved.add(d.blocker) })
  start.columnHits.forEach((h) => involved.add(h.item))

  const order = [...furniture].sort((a, b) => Number(involved.has(b.id)) - Number(involved.has(a.id)))
  let calls = 0

  for (let pass = 0; pass < 2; pass++) {
    let improved = false
    for (const item of order) {
      if (item.hidden || item.locked || item.mount === 'wall') continue
      const list = candidates(project, item).slice(0, 70)
      let best = { x: item.position.x, z: item.position.z, rotationY: item.rotationY }
      let bestScore = score(analyze({ ...project, design: { ...project.design, furniture } }))
      for (const c of list) {
        if (calls++ > 420) break
        if (c.x === best.x && c.z === best.z) continue
        const trial = furniture.map((f) => f.id === item.id
          ? { ...f, position: { ...f.position, x: c.x, z: c.z }, rotationY: c.rotationY }
          : f)
        const s = score(analyze({ ...project, design: { ...project.design, furniture: trial } }))
        if (s < bestScore - 1e-6) { bestScore = s; best = c }
      }
      if (best.x !== item.position.x || best.z !== item.position.z) {
        furniture = furniture.map((f) => f.id === item.id
          ? { ...f, position: { ...f.position, x: best.x, z: best.z }, rotationY: best.rotationY }
          : f)
        moved.add(item.id)
        improved = true
      }
    }
    if (!improved) break
  }

  const end = analyze({ ...project, design: { ...project.design, furniture } })
  const moves: Move[] = project.design.furniture
    .filter((f) => moved.has(f.id))
    .map((f) => {
      const now = furniture.find((x) => x.id === f.id)!
      return {
        id: f.id,
        name: f.name,
        from: { x: f.position.x, z: f.position.z },
        to: { x: now.position.x, z: now.position.z },
      }
    })

  return {
    furniture,
    moves,
    before,
    after: problems(end),
    minGapBefore,
    minGapAfter: end.minGap,
  }
}
