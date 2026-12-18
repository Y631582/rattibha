import { ContactShadows, Edges, Grid, Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera, TransformControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useState } from 'react'
import * as THREE from 'three'
import { CATALOG_BY_ID } from '../lib/catalog'
import { clampFootprint, polygonBounds, roomPolygon, wallsOf } from '../lib/geometry'
import type { FurnitureInstance } from '../lib/types'
import { useEditor } from '../store/editor'
import { FurnitureMesh } from './FurnitureMesh'
import { RoomMesh } from './RoomMesh'

function CameraRig() {
  const view = useEditor((s) => s.view)
  const room = useEditor((s) => s.project!.room)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const size = useThree((s) => s.size)

  useEffect(() => {
    const maxDim = Math.max(room.width, room.depth)
    // a portrait phone needs more distance for the same room to fit
    const aspect = size.width / Math.max(1, size.height)
    const d = (maxDim * 0.95 + 1.6) * (aspect < 1 ? 1.05 : 1)
    const h = room.height
    let pos: [number, number, number] = [d * 0.68, h * 1.15 + maxDim * 0.35, d * 0.68]
    if (view === 'top') pos = [0, maxDim * 1.75 + 1, 0.001]
    if (view === 'front') pos = [0, h * 0.55, maxDim * 1.55 + 1.5]
    if (view === 'side') pos = [maxDim * 1.55 + 1.5, h * 0.55, 0]
    camera.position.set(pos[0], pos[1], pos[2])
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const cam = camera as THREE.OrthographicCamera
      cam.zoom = Math.min(size.width, size.height) / (maxDim * 1.5)
      cam.updateProjectionMatrix()
    }
    // on a portrait phone the sheet covers the lower half, so aim lower to lift the room into view
    const target = new THREE.Vector3(0, view === 'top' ? 0 : h * 0.45 - (aspect < 1 ? 0.55 : 0), 0)
    camera.lookAt(target)
    if (controls) { controls.target.copy(target); controls.update() }
  }, [view, camera, controls, room.width, room.depth, room.height, size.width, size.height])

  return null
}

const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (v: number, sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t)
  return `rgb(${ch(0, 16)}, ${ch(0, 8)}, ${ch(0, 0)})`
}

/** Renders the current view at a higher pixel ratio when the export panel asks. */
function ShotGrabber() {
  const request = useEditor((s) => s.shotRequest)
  const setShot = useEditor((s) => s.setShot)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    if (!request) return
    const before = gl.getPixelRatio()
    try {
      gl.setPixelRatio(Math.min(3, Math.max(2, window.devicePixelRatio * 2)))
      gl.render(scene, camera)
      setShot(gl.domElement.toDataURL('image/png'))
    } catch {
      setShot(null)
    } finally {
      gl.setPixelRatio(before)
      gl.render(scene, camera)
    }
  }, [request, gl, scene, camera, setShot])

  return null
}

/**
 * The lights cast shadows into offscreen maps, and three re-renders those maps
 * every frame by default: two extra passes over the whole room, more draw calls
 * than the visible scene itself. Nothing in the room moves except when the
 * design changes, so the maps are baked on mount and re-baked on every change.
 */
function ShadowPolicy({ tick }: { tick: number }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    scene.traverse((o) => {
      const l = o as unknown as { isLight?: boolean; shadow?: { autoUpdate: boolean; needsUpdate: boolean } }
      if (l.isLight && l.shadow) {
        l.shadow.autoUpdate = false
        l.shadow.needsUpdate = true
      }
    })
  }, [scene, tick])
  return null
}

function Lights() {  const night = useEditor((s) => s.project!.design.lighting === 'night')
  const light = useEditor((s) => s.project!.design.light)
  const power = light?.power ?? 1
  const warmth = light?.warmth ?? 0.55
  const engineering = useEditor((s) => s.project!.design.viewMode === 'engineering')
  const room = useEditor((s) => s.project!.room)
  const lamps = useEditor((s) => s.project!.design.furniture.filter((f) => f.category === 'lighting' && !f.hidden))

  return (
    <>
      <ambientLight intensity={engineering ? 1.15 : (night ? 0.22 : 0.5) * power} />
      {!engineering && (
        <hemisphereLight args={[night ? '#243447' : mixHex('#dfe9f5', '#ffe9c9', warmth), '#6b5b45', (night ? 0.25 : 0.55) * power]} />
      )}
      <directionalLight
        position={[room.width * 0.9 + 4, 7.5, room.depth * 0.6 + 3]}
        intensity={engineering ? 0.55 : (night ? 0.12 : 2.1) * power}
        color={night ? '#9db4d0' : mixHex('#eaf2ff', '#ffcf9a', warmth)}
        castShadow={!engineering}
        shadow-mapSize={[512, 512]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0006}
      />
      {night && (
        <pointLight position={[0, room.height - 0.15, 0]} intensity={7} distance={9} color="#ffd9a8" castShadow={!engineering} />
      )}
      {night && lamps.map((l) => (
        <pointLight
          key={l.id}
          position={[l.position.x, l.size.height * 0.85, l.position.z]}
          intensity={3}
          distance={5}
          color="#ffd7a0"
        />
      ))}
    </>
  )
}

function SelectionOutline({ item }: { item: FurnitureInstance }) {
  return (
    <mesh position={[0, item.size.height / 2, 0]}>
      <boxGeometry args={[item.size.width + 0.05, item.size.height + 0.05, item.size.depth + 0.05]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      <Edges color="#12876B" lineWidth={1.6} />
    </mesh>
  )
}

function FurnitureLayer() {
  const furniture = useEditor((s) => s.project!.design.furniture)
  const engineering = useEditor((s) => s.project!.design.viewMode === 'engineering')
  const selectedId = useEditor((s) => s.selectedId)
  const select = useEditor((s) => s.select)
  const tool = useEditor((s) => s.tool)
  const snap = useEditor((s) => s.snap)
  const beginChange = useEditor((s) => s.beginChange)
  const updateFurniture = useEditor((s) => s.updateFurniture)

  return (
    <>
      {furniture.map((f) => {
        if (f.hidden) return null
        const selected = f.id === selectedId
        const group = (
          <group
            key={f.id}
            position={[f.position.x, f.position.y, f.position.z]}
            rotation-y={f.rotationY}
            onClick={(e) => { e.stopPropagation(); select(f.id) }}
          >
            <FurnitureMesh item={f} engineering={engineering} />
            {selected && <SelectionOutline item={f} />}
          </group>
        )
        if (!selected || f.locked || tool === 'select') return group
        return (
          <TransformControls
            key={`tc-${f.id}`}
            mode={tool}
            translationSnap={snap ? 0.05 : undefined}
            rotationSnap={snap ? Math.PI / 12 : undefined}
            scaleSnap={snap ? 0.05 : undefined}
            size={0.8}
            onMouseDown={beginChange}
            onObjectChange={(e) => {
              // the gizmo moves the piece freely, so the piece is pulled back
              // inside the room and back onto the floor on every frame of the
              // drag: a fast drag cannot push it through a wall, and it cannot
              // sink below the floor.
              const obj = (e?.target as unknown as { object?: THREE.Object3D })?.object as THREE.Group | undefined
              if (!obj || f.mount === 'wall' || tool !== 'translate') return
              const room = useEditor.getState().project!.room
              const size = { width: f.size.width * obj.scale.x, depth: f.size.depth * obj.scale.z }
              const p = clampFootprint(room, size, obj.rotation.y, { x: obj.position.x, z: obj.position.z })
              if (Math.abs(p.x - obj.position.x) > 0.0005 || Math.abs(p.z - obj.position.z) > 0.0005 || obj.position.y !== 0) {
                obj.position.set(p.x, 0, p.z)
              }
            }}
            onMouseUp={(e) => {
              const obj = (e?.target as unknown as { object?: THREE.Object3D })?.object
              const g = obj as THREE.Group | undefined
              if (!g) return
              // a wall piece stays on its wall: only the slide along it and the
              // height above the floor are taken from the drag
              if (f.mount === 'wall') {
                const poly = roomPolygon(useEditor.getState().project!.room)
                const wall = wallsOf(poly)[f.wallIndex ?? 0] ?? wallsOf(poly)[0]
                if (wall) {
                  const along = (g.position.x - wall.a.x) * wall.dir.x + (g.position.z - wall.a.z) * wall.dir.z
                  useEditor.getState().slideOnWall(f.id, along, Math.max(0, Math.min(2.6, g.position.y)))
                  g.position.set(f.position.x, f.position.y, f.position.z)
                  g.rotation.y = f.rotationY
                }
                return
              }
              const room = useEditor.getState().project!.room
              const kept = clampFootprint(room, { width: f.size.width * g.scale.x, depth: f.size.depth * g.scale.z }, g.rotation.y, { x: g.position.x, z: g.position.z })
              updateFurniture(f.id, {
                position: { x: kept.x, y: 0, z: kept.z },
                rotationY: +g.rotation.y.toFixed(4),
                size: {
                  width: +(f.size.width * g.scale.x).toFixed(3),
                  height: +(f.size.height * g.scale.y).toFixed(3),
                  depth: +(f.size.depth * g.scale.z).toFixed(3),
                },
              })
              g.scale.set(1, 1, 1)
            }}
          >
            {group}
          </TransformControls>
        )
      })}
    </>
  )
}

function Unit({ value, unit }: { value: string; unit: string }) {
  return (
    <>
      <span style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{value}</span>
      {` ${unit}`}
    </>
  )
}

const GREEN = '#0F5A49'
const AMBER = '#C08F2F'

/** Dimension lines drawn from the same geometry the analysis uses. */
function MeasureLayer() {
  const project = useEditor((s) => s.project)!
  const selectedId = useEditor((s) => s.selectedId)
  const design = project.design
  if (!design.showDims) return null

  const poly = roomPolygon(project.room)
  const walls = wallsOf(poly)
  const b = polygonBounds(poly)
  const sel = design.furniture.find((f) => f.id === selectedId)
  const rules = { drawer: 0.55, ...(design.rules ?? {}) }

  return (
    <group>
      {/* wall lengths, just inside each wall */}
      {walls.map((w) => {
        const mx = (w.a.x + w.b.x) / 2 + w.normal.x * 0.45
        const mz = (w.a.z + w.b.z) / 2 + w.normal.z * 0.45
        return (
          <group key={`wl-${w.index}`}>
            <Line
              points={[
                [w.a.x + w.normal.x * 0.06, 0.02, w.a.z + w.normal.z * 0.06],
                [w.b.x + w.normal.x * 0.06, 0.02, w.b.z + w.normal.z * 0.06],
              ]}
              color={GREEN}
              lineWidth={1.4}
              dashed
              dashSize={0.08}
              gapSize={0.05}
            />
            <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[mx, 0.42, mz]} style={{ pointerEvents: 'none' }}>
              <span style={{ background: GREEN, color: '#fff', fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 6, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
                <Unit value={w.length.toFixed(2)} unit="متر" />
              </span>
            </Html>
          </group>
        )
      })}

      {/* overall width and depth, outside the room */}
      <Line points={[[b.minX, 0.02, b.maxZ + 0.55], [b.maxX, 0.02, b.maxZ + 0.55]]} color={AMBER} lineWidth={1.6} />
      <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[(b.minX + b.maxX) / 2, 0.02, b.maxZ + 0.55]} style={{ pointerEvents: 'none' }}>
        <span style={{ background: AMBER, color: '#1A222D', fontSize: 11, fontWeight: 800, padding: '1px 6px', borderRadius: 6, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
          <Unit value={(b.maxX - b.minX).toFixed(2)} unit="متر" />
        </span>
      </Html>
      <Line points={[[b.minX - 0.55, 0.02, b.minZ], [b.minX - 0.55, 0.02, b.maxZ]]} color={AMBER} lineWidth={1.6} />
      <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[b.minX - 0.55, 0.02, (b.minZ + b.maxZ) / 2]} style={{ pointerEvents: 'none' }}>
        <span style={{ background: AMBER, color: '#1A222D', fontSize: 11, fontWeight: 800, padding: '1px 6px', borderRadius: 6, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
          <Unit value={(b.maxZ - b.minZ).toFixed(2)} unit="متر" />
        </span>
      </Html>

      {/* the selected piece: its own width, depth and height */}
      {sel && (
        <group position={[sel.position.x, 0, sel.position.z]} rotation-y={sel.rotationY}>
          <Line
            points={[[-sel.size.width / 2, 0.02, sel.size.depth / 2 + 0.12], [sel.size.width / 2, 0.02, sel.size.depth / 2 + 0.12]]}
            color={GREEN} lineWidth={1.4}
          />
          <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[0, 0.02, sel.size.depth / 2 + 0.12]} style={{ pointerEvents: 'none' }}>
            <span style={{ background: GREEN, color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
              <Unit value={String(Math.round(sel.size.width * 100))} unit="سم" />
            </span>
          </Html>
          <Line
            points={[[sel.size.width / 2 + 0.12, 0.02, -sel.size.depth / 2], [sel.size.width / 2 + 0.12, 0.02, sel.size.depth / 2]]}
            color={GREEN} lineWidth={1.4}
          />
          <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[sel.size.width / 2 + 0.12, 0.02, 0]} style={{ pointerEvents: 'none' }}>
            <span style={{ background: GREEN, color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
              <Unit value={String(Math.round(sel.size.depth * 100))} unit="سم" />
            </span>
          </Html>
          <Line
            points={[[-sel.size.width / 2, 0, sel.size.depth / 2], [-sel.size.width / 2, sel.size.height, sel.size.depth / 2]]}
            color={AMBER} lineWidth={1.4}
          />
          <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[-sel.size.width / 2, sel.size.height / 2, sel.size.depth / 2]} style={{ pointerEvents: 'none' }}>
            <span style={{ background: AMBER, color: '#1A222D', fontSize: 10.5, fontWeight: 800, padding: '1px 5px', borderRadius: 5, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
              <Unit value={String(Math.round(sel.size.height * 100))} unit="سم" />
            </span>
          </Html>

          {/* drawer / door clearance the piece needs in front of it */}
          {CATALOG_BY_ID[sel.catalogId]?.drawers && (
            <group position={[0, 0, -(sel.size.depth / 2 + rules.drawer / 2)]}>
              <mesh position={[0, 0.006, 0]} rotation-x={-Math.PI / 2}>
                <planeGeometry args={[sel.size.width, rules.drawer]} />
                <meshBasicMaterial color={AMBER} transparent opacity={0.22} depthWrite={false} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  )
}


/** Door swing and drawer clearance drawn for every piece, in engineering mode. */
function ClearanceZones() {
  const project = useEditor((s) => s.project)!
  const engineering = useEditor((s) => s.project!.design.viewMode === 'engineering')
  const design = project.design
  if (!engineering) return null
  const rules = { walkway: 0.6, door: 0.9, drawer: 0.55, ...(design.rules ?? {}) }
  const poly = roomPolygon(project.room)
  const walls = wallsOf(poly)

  return (
    <group>
      {project.room.openings.filter((o) => o.type === 'door').map((o) => {
        const wall = walls[o.wallIndex]
        if (!wall) return null
        const mid = o.offset + o.width / 2
        return (
          <mesh
            key={`dz-${o.id}`}
            position={[wall.a.x + wall.dir.x * mid + wall.normal.x * (rules.door / 2), 0.012, wall.a.z + wall.dir.z * mid + wall.normal.z * (rules.door / 2)]}
            rotation-x={-Math.PI / 2}
            rotation-z={-wall.rotY}
            raycast={() => null}
          >
            <planeGeometry args={[o.width, rules.door]} />
            <meshBasicMaterial color="#3B82F6" transparent opacity={0.16} depthWrite={false} />
          </mesh>
        )
      })}
      {design.furniture.filter((f) => !f.hidden && CATALOG_BY_ID[f.catalogId]?.drawers).map((f) => (
        <mesh
          key={`dw-${f.id}`}
          position={[f.position.x - Math.sin(f.rotationY) * (f.size.depth / 2 + rules.drawer / 2), 0.014,
            f.position.z - Math.cos(f.rotationY) * (f.size.depth / 2 + rules.drawer / 2)]}
          rotation-x={-Math.PI / 2}
          rotation-z={f.rotationY}
          raycast={() => null}
        >
          <planeGeometry args={[f.size.width, rules.drawer]} />
          <meshBasicMaterial color="#C08F2F" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Two clicks on the floor, one distance. Nothing is stored in the project. */
function MeasureTool() {
  const active = useEditor((s) => s.measure)
  const a = useEditor((s) => s.measureA)
  const b = useEditor((s) => s.measureB)
  if (!active) return null
  const dist = a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0

  return (
    <group>
      {a && (
        <mesh position={[a.x, 0.05, a.z]}>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshBasicMaterial color="#C08F2F" />
        </mesh>
      )}
      {a && b && (
        <>
          <Line points={[[a.x, 0.05, a.z], [b.x, 0.05, b.z]]} color="#C08F2F" lineWidth={2.5} />
          <mesh position={[b.x, 0.05, b.z]}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshBasicMaterial color="#C08F2F" />
          </mesh>
          <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[(a.x + b.x) / 2, 0.14, (a.z + b.z) / 2]} style={{ pointerEvents: 'none' }}>
            <span style={{ background: '#C08F2F', color: '#1A222D', fontSize: 11, fontWeight: 800, padding: '1px 6px', borderRadius: 6, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
              <Unit value={dist < 1 ? String(Math.round(dist * 100)) : dist.toFixed(2)} unit={dist < 1 ? 'سم' : 'متر'} />
            </span>
          </Html>
        </>
      )}
    </group>
  )
}

/** The walk check, drawn on the floor: the route and the tightest spot on it. */
function WalkLayer() {
  const path = useEditor((s) => s.walkPath)
  const project = useEditor((s) => s.project)
  if (!path || !project || !path.reachable || path.points.length < 2) return null
  const rules = { walkway: 0.6, ...(project.design.rules ?? {}) }
  const ok = path.width >= rules.walkway
  const color = ok ? '#0F5A49' : '#B4691F'

  const ends = [path.points[0], path.points[path.points.length - 1]]
  const pieces = [path.from, path.to].map((id) => project.design.furniture.find((f) => f.id === id))

  return (
    <group>
      <Line points={path.points.map((p) => [p.x, 0.06, p.z] as [number, number, number])} color={color} lineWidth={4} />
      {/* the route starts at a spot beside each piece, so tie it back to the piece itself */}
      {pieces.map((f, i) => (f ? (
        <Line
          key={`tie-${f.id}`}
          points={[[f.position.x, 0.06, f.position.z], [ends[i].x, 0.06, ends[i].z]]}
          color={color}
          lineWidth={1.6}
          dashed
          dashSize={0.1}
          gapSize={0.08}
        />
      ) : null))}
      {ends.map((p, i) => (
        <mesh key={i} position={[p.x, 0.065, p.z]}>
          <sphereGeometry args={[0.07, 14, 14]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
      <Html center distanceFactor={8} zIndexRange={[1, 0]} position={[path.tightest.x, 0.2, path.tightest.z]} style={{ pointerEvents: 'none' }}>
        <span style={{ background: color, color: '#fff', fontSize: 11, fontWeight: 800, padding: '1px 6px', borderRadius: 6, whiteSpace: 'nowrap', fontFamily: 'Cairo, sans-serif' }}>
          <Unit value={String(Math.round(path.width * 100))} unit="سم" />
        </span>
      </Html>
    </group>
  )
}

export function Scene() {
  const project = useEditor((s) => s.project)
  const ortho = useEditor((s) => s.ortho)
  const view = useEditor((s) => s.view)
  const select = useEditor((s) => s.select)
  const selectWall = useEditor((s) => s.selectWall)
  const selectedWall = useEditor((s) => s.selectedWall)
  const design = useEditor((s) => s.project!.design)

  if (!project) return null
  const engineering = design.viewMode === 'engineering'
  const night = design.lighting === 'night'

  return (
    <Canvas
      shadows={!engineering}
      dpr={[1, 1.5]}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onPointerMissed={() => { select(null); selectWall(null) }}
      className="touch-none"
    >
      <color attach="background" args={[night ? '#0e141b' : engineering ? '#f2f5f8' : '#e9eef4']} />
      <fog attach="fog" args={[night ? '#0e141b' : '#e9eef4', 18, 42]} />
      {ortho
        ? <OrthographicCamera makeDefault position={[8, 8, 8]} zoom={60} near={-100} far={200} />
        : <PerspectiveCamera makeDefault position={[8, 6, 8]} fov={48} near={0.05} far={200} />}
      <CameraRig />
      <Suspense fallback={null}>
        <Lights />
        <ShadowPolicy tick={project.updatedAt} />
        <RoomMesh
          room={project.room}
          design={design}
          selectedWall={selectedWall}
          onSelectWall={selectWall}
          engineering={engineering}
          hideCeiling={view === 'top'}
        />
        <FurnitureLayer />
        <MeasureLayer />
        <ClearanceZones />
        <MeasureTool />
        <WalkLayer />
        <ShotGrabber />
        {!engineering && !night && (
          <ContactShadows
            key={`cs-${project.updatedAt}`}
            frames={1}
            position={[0, 0.012, 0]} opacity={0.32} scale={Math.max(project.room.width, project.room.depth) * 2.2} blur={2.4} far={3.5} resolution={512} />
        )}
        <Grid
          position={[0, 0.004, 0]}
          args={[40, 40]}
          cellSize={0.25}
          cellThickness={0.5}
          cellColor={night ? '#2b3644' : '#c9d3dd'}
          sectionSize={1}
          sectionThickness={1}
          sectionColor={night ? '#3b4a5c' : '#9fadbb'}
          fadeDistance={26}
          fadeStrength={1.4}
          infiniteGrid
        />
      </Suspense>
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={1}
        maxDistance={30}
        maxPolarAngle={Math.PI / 2.02}
        target={[0, project.room.height * 0.45, 0]}
      />
    </Canvas>
  )
}
