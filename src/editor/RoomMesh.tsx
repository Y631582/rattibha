import { Edges, TransformControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { materialProps } from '../lib/catalog'
import { ceilingHeightAt, openingFrame, pointInPolygon, recessFrame, roomPolygon, wallGables, wallPanels, wallsOf } from '../lib/geometry'
import type { DesignState, RoomSpec } from '../lib/types'
import { useEditor } from '../store/editor'

export function useRoomGeometry(room: RoomSpec) {
  return useMemo(() => {
    const poly = roomPolygon(room)
    return { poly, panels: wallPanels(room, poly), walls: wallsOf(poly) }
  }, [room])
}

export function RoomMesh({
  room, design, selectedWall, onSelectWall, engineering, hideCeiling,
}: {
  room: RoomSpec
  design: DesignState
  selectedWall: number | null
  onSelectWall: (i: number) => void
  engineering: boolean
  hideCeiling: boolean
}) {
  const { poly, panels, walls } = useRoomGeometry(room)
  const camera = useThree((s) => s.camera)
  const selectedColumn = useEditor((s) => s.selectedColumn)
  const tool = useEditor((s) => s.tool)
  const frameRefs = useRef<Record<string, THREE.Group | null>>({})
  const ghostRefs = useRef<Record<string, THREE.Mesh | null>>({})
  const nicheRefs = useRef<Record<string, THREE.Group | null>>({})

  // the walls are single-sided, so a wall facing away disappears. Its opening
  // frame is solid geometry and would be left hanging in the air, so it follows
  // the same rule: visible only from the side the wall shows itself on.
  useFrame(() => {
    for (const o of room.openings) {
      const g = frameRefs.current[o.id]
      const wall = walls[o.wallIndex]
      if (!g || !wall) continue
      const px = wall.a.x + wall.dir.x * (o.offset + o.width / 2)
      const pz = wall.a.z + wall.dir.z * (o.offset + o.width / 2)
      const dot = (camera.position.x - px) * wall.normal.x + (camera.position.z - pz) * wall.normal.z
      g.visible = dot > 0
    }
    // a niche is solid geometry behind a hole in the wall, so it follows the wall
    for (const r of room.recesses ?? []) {
      const g = nicheRefs.current[r.id]
      const wall = walls[r.wallIndex]
      if (!g || !wall) continue
      const f = recessFrame(room, poly, r)
      if (!f) continue
      const dot = (camera.position.x - f.cx) * wall.normal.x + (camera.position.z - f.cz) * wall.normal.z
      g.visible = dot > 0
    }
    // a wall facing away is invisible from outside, so draw a faint ghost of it:
    // you keep seeing into the room, and a piece hanging on that wall no longer
    // looks like it is floating in the air
    for (const p of panels) {
      const g = ghostRefs.current[p.key]
      const wall = walls[p.wallIndex]
      if (!g || !wall) continue
      const dot = (camera.position.x - p.cx) * wall.normal.x + (camera.position.z - p.cz) * wall.normal.z
      g.visible = dot < 0
    }
  })

  const floorShape = useMemo(() => {
    const s = new THREE.Shape()
    poly.forEach((p, i) => (i === 0 ? s.moveTo(p.x, -p.z) : s.lineTo(p.x, -p.z)))
    s.closePath()
    return s
  }, [poly])

  const ceilShape = useMemo(() => {
    const s = new THREE.Shape()
    poly.forEach((p, i) => (i === 0 ? s.moveTo(p.x, p.z) : s.lineTo(p.x, p.z)))
    s.closePath()
    return s
  }, [poly])

  // a sloping ceiling is a flat polygon whose corners sit at different heights,
  // so it is triangulated from the room outline instead of extruded flat
  const slopeGeo = useMemo(() => {
    if (!room.ceiling?.slope) return null
    const pts = poly.map((p) => new THREE.Vector2(p.x, p.z))
    const faces = THREE.ShapeUtils.triangulateShape(pts, [])
    const verts: number[] = []
    for (const f of faces) {
      for (const i of f) {
        const p = poly[i]
        verts.push(p.x, ceilingHeightAt(room, poly, p), p.z)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    g.computeVertexNormals()
    return g
  }, [poly, room])

  const gables = useMemo(() => wallGables(room, poly), [room, poly])

  const floorMat = materialProps(design.floor.material)
  const ceilMat = materialProps(design.ceiling.material)
  const H = room.height
  const columnH = (c: { x: number; z: number }) => ceilingHeightAt(room, poly, { x: c.x, z: c.z })

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        receiveShadow
        position={[0, 0, 0]}
        onClick={(e) => {
          const st = useEditor.getState()
          if (!st.measure) return
          e.stopPropagation()
          st.addMeasurePoint({ x: e.point.x, z: e.point.z })
        }}
      >
        <shapeGeometry args={[floorShape]} />
        <meshStandardMaterial
          color={engineering ? '#F4F6F8' : design.floor.color}
          roughness={engineering ? 0.95 : floorMat.roughness}
          metalness={engineering ? 0 : floorMat.metalness}
          side={THREE.FrontSide}
        />
      </mesh>

      {!hideCeiling && (slopeGeo ? (
        <mesh geometry={slopeGeo}>
          <meshStandardMaterial
            color={engineering ? '#FFFFFF' : design.ceiling.color}
            roughness={engineering ? 0.95 : ceilMat.roughness}
            side={THREE.DoubleSide}
          />
        </mesh>
      ) : (
        <mesh rotation-x={Math.PI / 2} position={[0, H, 0]}>
          <shapeGeometry args={[ceilShape]} />
          <meshStandardMaterial
            color={engineering ? '#FFFFFF' : design.ceiling.color}
            roughness={engineering ? 0.95 : ceilMat.roughness}
            side={THREE.FrontSide}
          />
        </mesh>
      ))}

      {/* the wall triangle between the flat panels and the sloping ceiling */}
      {!hideCeiling && gables.map((g) => {
        const wall = walls[Number(g.key.split('-')[1])]
        const style = design.wallStyles[String(wall?.index ?? -1)]
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(g.tri.flat(), 3))
        geo.computeVertexNormals()
        return (
          <mesh key={g.key} geometry={geo}>
            <meshStandardMaterial
              color={engineering ? '#E4EAF0' : style?.color ?? '#EDE7DD'}
              roughness={engineering ? 0.9 : 0.9}
              side={THREE.DoubleSide}
            />
          </mesh>
        )
      })}

      {panels.map((p) => {
        const style = design.wallStyles[String(p.wallIndex)]
        const mat = materialProps(style?.material ?? 'paint')
        const isSel = selectedWall === p.wallIndex
        const wall = walls[p.wallIndex]
        // A single-sided plane on the inner face: from outside you always see into
        // the room, and from inside the wall you face is solid.
        const facesInward = wall.dir.x * wall.normal.z - wall.dir.z * wall.normal.x >= 0
        return (
          <mesh
            key={p.key}
            position={[p.cx + wall.normal.x * (p.t / 2), p.cy, p.cz + wall.normal.z * (p.t / 2)]}
            rotation-y={p.rotY + (facesInward ? 0 : Math.PI)}
            receiveShadow
            onClick={(e) => { e.stopPropagation(); onSelectWall(p.wallIndex) }}
          >
            <planeGeometry args={[p.w, p.h]} />
            <meshStandardMaterial
              color={isSel ? '#2FA98A' : engineering ? '#E4EAF0' : style?.color ?? '#EDE7DD'}
              roughness={engineering ? 0.9 : mat.roughness}
              metalness={engineering ? 0 : mat.metalness}
              side={THREE.FrontSide}
            />
            {engineering && <Edges color="#94A3B8" threshold={20} />}
          </mesh>
        )
      })}

      {/* faint outline of the walls behind the camera, so the room reads as closed */}
      {panels.map((p) => {
        const wall = walls[p.wallIndex]
        if (!wall) return null
        return (
          <mesh
            key={`ghost-${p.key}`}
            ref={(el) => { ghostRefs.current[p.key] = el }}
            position={[p.cx + wall.normal.x * (p.t / 2), p.cy, p.cz + wall.normal.z * (p.t / 2)]}
            rotation-y={p.rotY + (wall.dir.x * wall.normal.z - wall.dir.z * wall.normal.x >= 0 ? 0 : Math.PI)}
            visible={false}
            raycast={() => null}
          >
            <planeGeometry args={[p.w, p.h]} />
            <meshBasicMaterial color={engineering ? '#8FA3B5' : '#B9AF9C'} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )
      })}

      {(room.columns ?? []).map((c) => {
        const body = (
          <mesh
            key={c.id}
            position={[c.x, columnH(c) / 2, c.z]}
            castShadow
            receiveShadow
            onClick={(e) => { e.stopPropagation(); useEditor.getState().selectColumn(c.id) }}
          >
            {c.round
              ? <cylinderGeometry args={[Math.min(c.width, c.depth) / 2, Math.min(c.width, c.depth) / 2, columnH(c), 24]} />
              : <boxGeometry args={[c.width, columnH(c), c.depth]} />}
            <meshStandardMaterial
              color={engineering ? '#DCE3EA' : design.wallStyles[String(-1)]?.color ?? '#E6DFD2'}
              roughness={engineering ? 0.9 : 0.85}
              metalness={0}
            />
            {engineering && <Edges color="#94A3B8" threshold={20} />}
          </mesh>
        )
        // click a column and drag it on the floor; it is dropped where it lands
        if (selectedColumn !== c.id || tool === 'select') return body
        return (
          <TransformControls
            key={`tcc-${c.id}`}
            mode="translate"
            translationSnap={0.05}
            size={0.7}
            onMouseDown={() => useEditor.getState().beginChange()}
            onMouseUp={(e) => {
              const obj = (e?.target as unknown as { object?: THREE.Object3D })?.object
              const m = obj as THREE.Mesh | undefined
              if (!m) return
              const st = useEditor.getState()
              const rm = st.project!.room
              const nx = +m.position.x.toFixed(3)
              const nz = +m.position.z.toFixed(3)
              if (pointInPolygon({ x: nx, z: nz }, roomPolygon(rm))) {
                st.setRoom({ ...rm, columns: (rm.columns ?? []).map((k) => k.id === c.id ? { ...k, x: nx, z: nz } : k) })
              }
              m.position.set(c.x, columnH(c) / 2, c.z)
            }}
          >
            {body}
          </TransformControls>
        )
      })}

      {(room.recesses ?? []).map((r) => {
        const f = recessFrame(room, poly, r)
        if (!f) return null
        const style = design.wallStyles[String(r.wallIndex)]
        const color = engineering ? '#DCE3EA' : style?.color ?? '#EDE7DD'
        const mat = (
          <meshStandardMaterial color={color} roughness={engineering ? 0.9 : 0.9} metalness={0} side={THREE.DoubleSide} />
        )
        return (
          <group
            key={r.id}
            ref={(el) => { nicheRefs.current[r.id] = el }}
            position={[f.cx, 0, f.cz]}
            rotation-y={f.rotY}
          >
            {/* back of the pocket, facing the room */}
            <mesh position={[0, f.sill + f.height / 2, f.out * f.depth]}>
              <planeGeometry args={[f.width, f.height]} />
              {mat}
            </mesh>
            {[-1, 1].map((sd) => (
              <mesh key={sd} position={[(sd * f.width) / 2, f.sill + f.height / 2, (f.out * f.depth) / 2]} rotation-y={Math.PI / 2}>
                <planeGeometry args={[f.depth, f.height]} />
                {mat}
              </mesh>
            ))}
            <mesh position={[0, f.sill, (f.out * f.depth) / 2]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[f.width, f.depth]} />
              {mat}
            </mesh>
            <mesh position={[0, f.sill + f.height, (f.out * f.depth) / 2]} rotation-x={Math.PI / 2}>
              <planeGeometry args={[f.width, f.depth]} />
              {mat}
            </mesh>
          </group>
        )
      })}

      {room.openings.map((o) => {
        const f = openingFrame(room, poly, o)
        if (!f) return null
        const isDoor = o.type === 'door'
        const frameColor = engineering ? '#64748B' : '#F3EFE6'
        return (
          <group
            key={o.id}
            ref={(el) => { frameRefs.current[o.id] = el }}
            position={[f.cx, 0, f.cz]}
            rotation-y={f.rotY}
          >
            <mesh position={[0, f.y, 0]} castShadow>
              <boxGeometry args={[Math.max(0.05, o.width - 0.08), Math.max(0.05, o.height - 0.08), 0.035]} />
              <meshStandardMaterial
                color={engineering ? '#CBD5E1' : isDoor ? '#8A5A38' : '#C7DEE7'}
                roughness={isDoor ? 0.55 : 0.06}
                metalness={isDoor ? 0.05 : 0.15}
                transparent={!isDoor && !engineering}
                opacity={isDoor || engineering ? 1 : 0.32}
              />
            </mesh>
            <mesh position={[0, o.sill + o.height, 0]}>
              <boxGeometry args={[o.width, 0.05, room.wallThickness + 0.03]} />
              <meshStandardMaterial color={frameColor} roughness={0.8} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[(s * o.width) / 2, f.y, 0]}>
                <boxGeometry args={[0.05, o.height, room.wallThickness + 0.03]} />
                <meshStandardMaterial color={frameColor} roughness={0.8} />
              </mesh>
            ))}
            {isDoor && (
              <mesh position={[o.width / 2 - 0.09, o.sill + 1.05, 0.05]}>
                <sphereGeometry args={[0.035, 12, 12]} />
                <meshStandardMaterial color="#B08D57" metalness={0.7} roughness={0.3} />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}
