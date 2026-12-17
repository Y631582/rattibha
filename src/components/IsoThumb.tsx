import { CATALOG_BY_ID, ROLE_COLORS, type Part } from '../lib/catalog'
import type { FurnitureInstance } from '../lib/types'

/**
 * A small isometric drawing of a piece, built from the same parametric parts the
 * 3D scene uses. Deterministic and cheap, so a list of fifty pieces costs nothing.
 */
export function IsoThumb({
  item, size = 120, className,
}: { item: Pick<FurnitureInstance, 'catalogId' | 'color' | 'size'>; size?: number; className?: string }) {
  const cat = CATALOG_BY_ID[item.catalogId]
  if (!cat) return null

  const W = item.size.width
  const H = item.size.height
  const D = item.size.depth
  const k = Math.cos(Math.PI / 6)
  const s = Math.sin(Math.PI / 6)

  const proj = (x: number, y: number, z: number): [number, number] => [
    (x - z) * k,
    (x + z) * s - y,
  ]

  type Face = { points: string; fill: string; stroke: string }
  const faces: { depth: number; faces: Face[] }[] = []

  const colorOf = (p: Part) => (p.role === 'main' ? item.color : ROLE_COLORS[p.role])
  const shade = (hex: string, amount: number) => {
    const n = parseInt(hex.replace('#', ''), 16)
    const r = Math.min(255, Math.max(0, ((n >> 16) & 255) + amount))
    const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + amount))
    const b = Math.min(255, Math.max(0, (n & 255) + amount))
    return `rgb(${r},${g},${b})`
  }

  for (const p of cat.parts) {
    const w = p.w * W
    const h = p.h * H
    const d = p.d * D
    const cx = (p.x - 0.5) * W
    const cz = (p.z - 0.5) * D
    const y0 = p.y * H - h / 2
    const y1 = y0 + h
    const x0 = cx - w / 2
    const x1 = cx + w / 2
    const z0 = cz - d / 2
    const z1 = cz + d / 2
    const base = colorOf(p)
    const line = 'rgba(20,26,34,0.18)'

    const top = [proj(x0, y1, z0), proj(x1, y1, z0), proj(x1, y1, z1), proj(x0, y1, z1)]
    const left = [proj(x0, y1, z1), proj(x1, y1, z1), proj(x1, y0, z1), proj(x0, y0, z1)]
    const right = [proj(x1, y1, z0), proj(x1, y1, z1), proj(x1, y0, z1), proj(x1, y0, z0)]

    const toPath = (pts: [number, number][]) => pts.map((q) => q.join(',')).join(' ')
    faces.push({
      depth: cx + cz,
      faces: [
        { points: toPath(top), fill: shade(base, 26), stroke: line },
        { points: toPath(left), fill: shade(base, -6), stroke: line },
        { points: toPath(right), fill: shade(base, -30), stroke: line },
      ],
    })
  }

  faces.sort((a, b) => a.depth - b.depth)

  const all: [number, number][] = []
  for (const f of faces) for (const face of f.faces) {
    for (const pair of face.points.split(' ')) {
      const [x, y] = pair.split(',').map(Number)
      all.push([x, y])
    }
  }
  const minX = Math.min(...all.map((p) => p[0]))
  const maxX = Math.max(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1]))
  const maxY = Math.max(...all.map((p) => p[1]))
  const pad = 0.08
  const vw = maxX - minX + pad * 2
  const vh = maxY - minY + pad * 2

  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${vw} ${vh}`}
      width={size}
      height={size}
      className={className}
      aria-label={cat.name}
      style={{ overflow: 'visible' }}
    >
      {faces.map((f, i) => (
        <g key={i}>
          {f.faces.map((face, j) => (
            <polygon key={j} points={face.points} fill={face.fill} stroke={face.stroke} strokeWidth={0.006} />
          ))}
        </g>
      ))}
    </svg>
  )
}
