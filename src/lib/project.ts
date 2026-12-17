import { defaultRoom, uid } from './geometry'
import type { DesignState, Project, RoomSpec } from './types'

export function emptyDesign(): DesignState {
  return {
    furniture: [],
    wallStyles: {},
    floor: { color: '#C9B79B', material: 'wood', roughness: 0.7 },
    ceiling: { color: '#F7F5F0', material: 'paint', roughness: 0.95 },
    lighting: 'day',
    viewMode: 'realistic',
  }
}

export function newProject(userId: string, name: string, description: string, room: RoomSpec = defaultRoom()): Project {
  const now = Date.now()
  return {
    id: uid('prj'),
    userId,
    name: name.trim() || 'مشروع جديد',
    description: description.trim(),
    createdAt: now,
    updatedAt: now,
    room: JSON.parse(JSON.stringify(room)) as RoomSpec,
    design: emptyDesign(),
    baseline: emptyDesign(),
  }
}
