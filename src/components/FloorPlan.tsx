import { CATALOG_BY_ID } from '../lib/catalog'
import { polygonBounds, polygonCentroid, roomPolygon } from '../lib/geometry'
import type { DesignState, RoomSpec } from '../lib/types'

/** A real floor plan drawn from the same geometry the 3D scene uses. */
export function FloorPlan({
  room, design, className, showFurniture = true, stroke = '#0F5A49', fill = '#F1EDE4',
}: {
  room: RoomSpec
  design?: DesignState
  className?: string
  showFurniture?: boolean
  stroke?: string
  fill?: string
}) {
  const poly = roomPolygon(room)
  const b = polygonBounds(poly)
  const pad = 0.25
  const w = b.maxX - b.minX + pad * 2
  const h = b.maxZ - b.minZ + pad * 2
  const tx = (x: number) => x - b.minX + pad
  const tz = (z: number) => z - b.minZ + pad

  const points = poly.map((p) => `${tx(p.x).toFixed(3)},${tz(p.z).toFixed(3)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} role="img" aria-label="مخطط الأوضة">
      <polygon points={points} fill={fill} stroke={stroke} strokeWidth={0.045} strokeLinejoin="round" />
      {showFurniture && design?.furniture.filter((f) => !f.hidden).map((f) => {
        const cat = CATALOG_BY_ID[f.catalogId]
        if (cat && cat.obstacle === false) {
          return (
            <rect
              key={f.id}
              x={tx(f.position.x) - f.size.width / 2}
              y={tz(f.position.z) - f.size.depth / 2}
              width={f.size.width}
              height={f.size.depth}
              fill="none"
              stroke="#B9A88F"
              strokeWidth={0.02}
              strokeDasharray="0.08 0.06"
              transform={`rotate(${(f.rotationY * 180) / Math.PI} ${tx(f.position.x)} ${tz(f.position.z)})`}
            />
          )
        }
        return (
          <rect
            key={f.id}
            x={tx(f.position.x) - f.size.width / 2}
            y={tz(f.position.z) - f.size.depth / 2}
            width={f.size.width}
            height={f.size.depth}
            rx={0.03}
            fill={f.color}
            fillOpacity={0.75}
            stroke={stroke}
            strokeOpacity={0.35}
            strokeWidth={0.015}
            transform={`rotate(${(f.rotationY * 180) / Math.PI} ${tx(f.position.x)} ${tz(f.position.z)})`}
          />
        )
      })}
      {(room.columns ?? []).map((c) => (
        c.round
          ? <circle key={c.id} cx={tx(c.x)} cy={tz(c.z)} r={Math.min(c.width, c.depth) / 2} fill={stroke} fillOpacity={0.5} />
          : <rect key={c.id} x={tx(c.x) - c.width / 2} y={tz(c.z) - c.depth / 2} width={c.width} height={c.depth} fill={stroke} fillOpacity={0.5} />
      ))}
      {(room.recesses ?? []).map((r) => {
        // a niche reads as a shallow pocket behind the wall line
        const p1 = poly[r.wallIndex]
        const p2 = poly[(r.wallIndex + 1) % poly.length]
        if (!p1 || !p2) return null
        const dx = p2.x - p1.x
        const dz = p2.z - p1.z
        const len = Math.hypot(dx, dz) || 1
        const ux = dx / len
        const uz = dz / len
        const c = polygonCentroid(poly)
        let nx = -uz
        let nz = ux
        const mx = (p1.x + p2.x) / 2
        const mz = (p1.z + p2.z) / 2
        if ((c.x - mx) * nx + (c.z - mz) * nz < 0) { nx = -nx; nz = -nz }
        const a1 = { x: p1.x + ux * r.offset, z: p1.z + uz * r.offset }
        const a2 = { x: p1.x + ux * (r.offset + r.width), z: p1.z + uz * (r.offset + r.width) }
        const b1 = { x: a1.x - nx * r.depth, z: a1.z - nz * r.depth }
        const b2 = { x: a2.x - nx * r.depth, z: a2.z - nz * r.depth }
        const pts = `${tx(a1.x)},${tz(a1.z)} ${tx(a2.x)},${tz(a2.z)} ${tx(b2.x)},${tz(b2.z)} ${tx(b1.x)},${tz(b1.z)}`
        return (
          <polygon
            key={r.id}
            points={pts}
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth={0.03}
            strokeDasharray="0.07 0.05"
          />
        )
      })}
      {room.openings.map((o) => {
        // door / window marks on the wall they belong to
        const p1 = poly[o.wallIndex]
        const p2 = poly[(o.wallIndex + 1) % poly.length]
        if (!p1 || !p2) return null
        const dx = p2.x - p1.x
        const dz = p2.z - p1.z
        const len = Math.hypot(dx, dz) || 1
        const ux = dx / len
        const uz = dz / len
        const a = { x: p1.x + ux * o.offset, z: p1.z + uz * o.offset }
        const bpt = { x: p1.x + ux * (o.offset + o.width), z: p1.z + uz * (o.offset + o.width) }
        return (
          <line
            key={o.id}
            x1={tx(a.x)} y1={tz(a.z)} x2={tx(bpt.x)} y2={tz(bpt.z)}
            stroke={o.type === 'door' ? '#C08F2F' : '#5B93B8'}
            strokeWidth={0.06}
            strokeLinecap="round"
          />
        )
      })}
    </svg>
  )
}
