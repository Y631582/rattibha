import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import { FurnitureMesh } from '../editor/FurnitureMesh'
import { RoomMesh } from '../editor/RoomMesh'
import type { DesignState, RoomSpec } from '../lib/types'

export interface CamView {
  theta: number
  phi: number
  radius: number
}

export function defaultView(room: RoomSpec): CamView {
  const maxDim = Math.max(room.width, room.depth)
  return { theta: Math.PI / 4, phi: Math.PI / 3.4, radius: maxDim * 1.35 + 1.6 }
}

/**
 * Two scenes, one camera: whatever you drag on one side, the other side shows
 * from the same angle, so the comparison is honest.
 */
function SharedCamera({ view, id, onMove, room }: {
  view: CamView
  id: string
  onMove: (v: CamView, id: string) => void
  room: RoomSpec
}) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as
    | { target: THREE.Vector3; update: () => void; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void }
    | null

  const target = new THREE.Vector3(0, Math.min(1.1, room.height * 0.42), 0)

  useEffect(() => {
    camera.position.setFromSphericalCoords(view.radius, view.phi, view.theta).add(target)
    camera.lookAt(target)
    if (controls) {
      controls.target.copy(target)
      controls.update()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.theta, view.phi, view.radius, camera, controls])

  useEffect(() => {
    if (!controls) return
    const report = () => {
      const off = camera.position.clone().sub(controls.target)
      const s = new THREE.Spherical().setFromVector3(off)
      onMove({ theta: s.theta, phi: s.phi, radius: s.radius }, id)
    }
    controls.addEventListener('end', report)
    return () => controls.removeEventListener('end', report)
  }, [controls, camera, id, onMove])

  return null
}

/** One side of the before/after: the room as it is, in 3D. */
export function DesignScene({ room, design, view, onMove, id }: {
  room: RoomSpec
  design: DesignState
  view: CamView
  onMove: (v: CamView, id: string) => void
  id: string
}) {
  const items = design.furniture.filter((f) => !f.hidden)

  return (
    <Canvas
      shadows={false}
      dpr={[1, 1.5]}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      camera={{ fov: 46, position: [4, 4, 4] }}
      className="touch-none"
    >
      <color attach="background" args={['#F1EBDF']} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#e2ecf6', '#7d6b52', 0.55]} />
      <directionalLight position={[5, 9, 4]} intensity={1.5} />
      <directionalLight position={[-5, 6, -4]} intensity={0.35} />
      <RoomMesh
        room={room}
        design={design}
        selectedWall={null}
        onSelectWall={() => {}}
        engineering={false}
        hideCeiling
      />
      {items.map((f) => (
        <group key={f.id} position={[f.position.x, f.position.y, f.position.z]} rotation-y={f.rotationY}>
          <FurnitureMesh item={f} engineering={false} />
        </group>
      ))}
      <OrbitControls
        makeDefault
        enableDamping={false}
        minDistance={1}
        maxDistance={26}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, Math.min(1.1, room.height * 0.42), 0]}
      />
      <SharedCamera view={view} id={id} onMove={onMove} room={room} />
    </Canvas>
  )
}
