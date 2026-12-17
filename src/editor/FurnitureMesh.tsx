import { Edges } from '@react-three/drei'
import { CATALOG_BY_ID, ROLE_COLORS, materialProps } from '../lib/catalog'
import type { FurnitureInstance } from '../lib/types'

export function FurnitureMesh({ item, engineering }: { item: FurnitureInstance; engineering: boolean }) {
  const cat = CATALOG_BY_ID[item.catalogId]
  if (!cat) return null
  const mat = materialProps(item.material)
  const { width: W, height: H, depth: D } = item.size

  return (
    <group>
      {cat.parts.map((p, i) => {
        const w = Math.max(0.01, p.w * W)
        const h = Math.max(0.01, p.h * H)
        const d = Math.max(0.01, p.d * D)
        const x = (p.x - 0.5) * W
        const y = p.y * H
        const z = (p.z - 0.5) * D
        const color = engineering ? '#DDE5EC' : p.role === 'main' ? item.color : ROLE_COLORS[p.role]
        const isGlass = p.role === 'glass' && !engineering
        return (
          <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
            {p.kind === 'cylinder'
              ? <cylinderGeometry args={[Math.min(w, d) / 2, Math.min(w, d) / 2, h, 24]} />
              : <boxGeometry args={[w, h, d]} />}
            <meshStandardMaterial
              color={color}
              roughness={engineering ? 0.9 : isGlass ? 0.08 : mat.roughness}
              metalness={engineering ? 0 : isGlass ? 0.2 : mat.metalness}
              transparent={isGlass}
              opacity={isGlass ? 0.45 : 1}
            />
            {engineering && <Edges scale={1.002} color="#7C8B9B" threshold={15} />}
          </mesh>
        )
      })}
    </group>
  )
}
