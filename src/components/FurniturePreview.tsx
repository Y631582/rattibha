import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { BookmarkPlus, Plus } from 'lucide-react'
import { FurnitureMesh } from '../editor/FurnitureMesh'
import { CATEGORY_LABEL, type CatalogItem } from '../lib/catalog'
import { fmtLen } from '../lib/geometry'
import { t } from '../lib/i18n'
import type { FurnitureInstance } from '../lib/types'
import { Badge, Button, Modal } from './ui'

function asInstance(item: CatalogItem, color?: string): FurnitureInstance {
  return {
    id: 'preview', catalogId: item.id, name: item.name, category: item.category,
    position: { x: 0, y: 0, z: 0 }, rotationY: 0, size: { ...item.size },
    color: color ?? item.color, material: item.material, locked: false, hidden: false,
  }
}

/** A real 3D look at one piece before it goes into the room. */
export function FurniturePreview({
  item, color, open, onClose, onAdd, onSave, canAdd,
}: {
  item: CatalogItem | null
  color?: string
  open: boolean
  onClose: () => void
  onAdd: (item: CatalogItem) => void
  onSave?: (item: CatalogItem) => void
  canAdd: boolean
}) {
  if (!item) return null
  const instance = asInstance(item, color)
  const camDist = Math.max(item.size.width, item.size.depth, item.size.height) * 1.6 + 0.6

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item.name}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>
          {onSave && (
            <Button variant="secondary" onClick={() => onSave(item)}>
              <BookmarkPlus size={15} /> {t('library.savePersonal')}
            </Button>
          )}
          <Button onClick={() => onAdd(item)} disabled={!canAdd}>
            <Plus size={15} /> {t('library.addToProject')}
          </Button>
        </>
      }
    >
      <div className="overflow-hidden rounded-xl bg-gradient-to-b from-[#F3EEE4] to-[#E4DCCB] dark:from-ink-700 dark:to-ink-800">
        <div className="h-64 w-full sm:h-72">
          <Canvas camera={{ position: [camDist * 0.9, camDist * 0.75, camDist], fov: 38 }} dpr={[1, 1.6]}>
            <color attach="background" args={['#EFE9DD']} />
            <ambientLight intensity={0.85} />
            <hemisphereLight args={['#ffffff', '#8a7a63', 0.5]} />
            <directionalLight position={[3, 6, 2]} intensity={2.2} castShadow={false} />
            <directionalLight position={[-3, 3, -2]} intensity={0.5} />
            <group position={[0, -item.size.height / 2, 0]}>
              <FurnitureMesh item={instance} engineering={false} />
            </group>
            <OrbitControls autoRotate autoRotateSpeed={1.4} enablePan={false} minDistance={camDist * 0.5} maxDistance={camDist * 2.4} />
          </Canvas>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge tone="brand">{CATEGORY_LABEL[item.category]}</Badge>
        <span className="num text-[12px] font-semibold text-ink-500 dark:text-ink-300">
          {fmtLen(item.size.width)} × {fmtLen(item.size.depth)} × {fmtLen(item.size.height)}
        </span>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-ink-400">
        اسحب الصورة عشان تلف القطعة وتشوفها من أي ناحية. المقاس ده هو اللي هيتحسب في المساحات والتداخل.
      </p>
    </Modal>
  )
}
