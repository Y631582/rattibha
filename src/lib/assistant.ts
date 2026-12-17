import { analyze, type Analysis } from './analysis'
import { fmtLen, roomPolygon, wallsOf, type Wall } from './geometry'
import type { DesignState, FurnitureInstance, Project } from './types'

/**
 * One suggestion, with the numbers it was built from. Nothing here guesses a
 * measurement: every fact line is read out of the same analysis the engineering
 * panel shows, and a suggestion that has no room for a piece is not offered.
 */
export interface Suggestion {
  id: string
  title: string
  detail: string
  facts: string[]
  action: string
  apply: () => Partial<DesignState>
}

interface Span { wall: Wall; from: number; to: number; length: number }

/** Gaps along each wall that are long enough to hold a piece. */
function freeSpans(project: Project): Span[] {
  const poly = roomPolygon(project.room)
  const walls = wallsOf(poly)
  const out: Span[] = []
  for (const wall of walls) {
    const busy: [number, number][] = []
    for (const o of project.room.openings) {
      if (o.wallIndex !== wall.index) continue
      busy.push([o.offset, o.offset + o.width])
    }
    for (const f of project.design.furniture) {
      if (f.hidden || f.mount === 'wall') continue
      // project the piece onto the wall line
      const corners = [
        { x: f.position.x - f.size.width / 2, z: f.position.z - f.size.depth / 2 },
        { x: f.position.x + f.size.width / 2, z: f.position.z - f.size.depth / 2 },
        { x: f.position.x + f.size.width / 2, z: f.position.z + f.size.depth / 2 },
        { x: f.position.x - f.size.width / 2, z: f.position.z + f.size.depth / 2 },
      ]
      let near = Infinity
      let t0 = Infinity
      let t1 = -Infinity
      for (const c of corners) {
        const d = Math.abs((c.x - wall.a.x) * wall.normal.x + (c.z - wall.a.z) * wall.normal.z)
        near = Math.min(near, d)
        const t = (c.x - wall.a.x) * wall.dir.x + (c.z - wall.a.z) * wall.dir.z
        t0 = Math.min(t0, t)
        t1 = Math.max(t1, t)
      }
      if (near > 0.35) continue
      busy.push([Math.max(0, t0), Math.min(wall.length, t1)])
    }
    busy.sort((a, b) => a[0] - b[0])
    let cursor = 0
    for (const [s, e] of busy) {
      if (s - cursor > 0.6) out.push({ wall, from: cursor, to: s, length: s - cursor })
      cursor = Math.max(cursor, e)
    }
    if (wall.length - cursor > 0.6) out.push({ wall, from: cursor, to: wall.length, length: wall.length - cursor })
  }
  return out.sort((a, b) => b.length - a.length)
}

/** Put a piece flat against a wall, inside a measured free span. */
function placedAgainst(span: Span, item: FurnitureInstance, wallThickness: number, turn = 0): { x: number; z: number; rotationY: number } {
  const mid = span.from + span.length / 2
  const off = item.size.depth / 2 + wallThickness / 2 + 0.01
  return {
    x: +(span.wall.a.x + span.wall.dir.x * mid + span.wall.normal.x * off).toFixed(3),
    z: +(span.wall.a.z + span.wall.dir.z * mid + span.wall.normal.z * off).toFixed(3),
    rotationY: +(span.wall.rotY + turn).toFixed(4),
  }
}

const nameOf = (project: Project, id: string) => project.design.furniture.find((f) => f.id === id)?.name ?? 'قطعة'

export function buildSuggestions(project: Project, result?: Analysis): Suggestion[] {
  const res = result ?? analyze(project)
  const spans = freeSpans(project)
  const pieces = project.design.furniture
  const out: Suggestion[] = []
  const used = new Set<string>()

  const moveToWall = (
    item: FurnitureInstance, reason: string, extra: string[], title: string, id: string,
  ): Suggestion | null => {
    // only offer a spot the engine agrees is no worse: no new error after the move
    let chosen: { span: Span; spot: { x: number; z: number; rotationY: number } } | null = null
    for (const s of spans.filter((x) => x.length >= item.size.width + 0.1)) {
      // try the piece both ways round: one turn may point its drawers at a wall
      for (const turn of [0, Math.PI]) {
        const spot = placedAgainst(s, item, project.room.wallThickness, turn)
        const moved = project.design.furniture.map((f) => f.id === item.id
          ? { ...f, position: { ...f.position, x: spot.x, z: spot.z }, rotationY: spot.rotationY }
          : f)
        const after = analyze({ ...project, design: { ...project.design, furniture: moved } })
        const bad =
          after.outside.includes(item.id) ||
          after.columnHits.some((h) => h.item === item.id) ||
          after.doorBlocks.some((d) => d.item === item.id) ||
          after.drawerBlocks.some((d) => d.item === item.id || d.blocker === item.id) ||
          after.drawerWalls.includes(item.id) ||
          after.collisions.some((c) => c.a === item.id || c.b === item.id)
        if (!bad) { chosen = { span: s, spot }; break }
      }
      if (chosen) break
    }
    if (!chosen) return null
    const span = chosen.span
    const spot = chosen.spot
    return {
      id,
      title,
      detail: reason,
      facts: [
        `عرض «${item.name}» ${fmtLen(item.size.width)}`,
        `أطول مسافة فاضية على حيطة ${span.wall.index + 1} ${fmtLen(span.length)}`,
        ...extra,
      ],
      action: `ننقلها لحيطة ${span.wall.index + 1}`,
      apply: () => ({
        furniture: project.design.furniture.map((f) => f.id === item.id
          ? { ...f, position: { ...f.position, x: spot.x, z: spot.z }, rotationY: spot.rotationY }
          : f),
      }),
    }
  }

  // a piece standing outside the room
  for (const id of res.outside.slice(0, 2)) {
    const item = pieces.find((f) => f.id === id)
    if (!item || used.has(item.id)) continue
    used.add(item.id)
    const s = moveToWall(item, 'القطعة دي واقعة برّه حدود الأوضة.', [], `«${item.name}» برّه الأوضة`, `out-${item.id}`)
    if (s) out.push(s)
  }

  // two pieces in the same place: the smaller one gives way
  for (const c of res.collisions.slice(0, 3)) {
    const a = pieces.find((f) => f.id === c.a)
    const b = pieces.find((f) => f.id === c.b)
    if (!a || !b) continue
    const small = a.size.width * a.size.depth <= b.size.width * b.size.depth ? a : b
    const big = small === a ? b : a
    if (used.has(small.id)) continue
    used.add(small.id)
    const s = moveToWall(
      small,
      `«${small.name}» و«${big.name}» واقفين فوق بعض. الأصغر هو اللي يتحرك.`,
      [`مساحة «${small.name}» ${(small.size.width * small.size.depth).toFixed(2)} م² مقابل ${(big.size.width * big.size.depth).toFixed(2)} م² لـ«${big.name}»`],
      `«${small.name}» فوق «${big.name}»`,
      `col-${small.id}`,
    )
    if (s) out.push(s)
  }

  // a door that cannot open
  for (const d of res.doorBlocks.slice(0, 2)) {
    const item = pieces.find((f) => f.id === d.item)
    const door = project.room.openings.find((o) => o.id === d.door)
    if (!item || used.has(item.id)) continue
    used.add(item.id)
    const s = moveToWall(
      item,
      `«${item.name}» واقفة قصاد الباب ومش سايبة له مساحة يفتح.`,
      door ? [`عرض الباب ${fmtLen(door.width)}`] : [],
      `«${item.name}» سادّة الباب`,
      `door-${item.id}`,
    )
    if (s) out.push(s)
  }

  // a drawer that cannot open
  for (const d of res.drawerBlocks.slice(0, 2)) {
    const blocker = pieces.find((f) => f.id === d.blocker)
    if (!blocker || used.has(blocker.id)) continue
    used.add(blocker.id)
    const s = moveToWall(
      blocker,
      `«${blocker.name}» واقفة قصاد درج «${nameOf(project, d.item)}» ومش سايباه يفتح.`,
      [],
      `درج «${nameOf(project, d.item)}» مش بيفتح`,
      `drawer-${blocker.id}`,
    )
    if (s) out.push(s)
  }

  // a piece standing inside a column
  for (const h of res.columnHits.slice(0, 2)) {
    const item = pieces.find((f) => f.id === h.item)
    if (!item || used.has(item.id)) continue
    used.add(item.id)
    const s = moveToWall(item, `«${item.name}» واقفة جوه عمود.`, [], `«${item.name}» جوه عمود`, `col2-${item.id}`)
    if (s) out.push(s)
  }

  // a piece floating away from every wall, with a wall free enough to take it
  const floating = pieces
    .filter((f) => !f.hidden && !f.mount && isMovable(f) && (res.wallGaps[f.id] ?? 0) > 0.8)
    .sort((a, b) => (res.wallGaps[b.id] ?? 0) - (res.wallGaps[a.id] ?? 0))
  for (const item of floating.slice(0, 2)) {
    if (used.has(item.id)) continue
    used.add(item.id)
    const s = moveToWall(
      item,
      `«${item.name}» واقفة بعيد عن الحيطة، وده بياكل من مساحة الحركة في نص الأوضة.`,
      [`المسافة بينها وبين أقرب حيطة ${fmtLen(res.wallGaps[item.id] ?? 0)}`],
      `«${item.name}» في النص على الفاضي`,
      `float-${item.id}`,
    )
    if (s) out.push(s)
  }

  return out.slice(0, 6)
}

function isMovable(f: FurnitureInstance): boolean {
  return !f.locked
}
