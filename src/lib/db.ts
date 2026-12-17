import Dexie, { type Table } from 'dexie'
import type { DesignVersion, PersonalFurniture, Project, User } from './types'

export class RattibhaDB extends Dexie {
  users!: Table<User, string>
  projects!: Table<Project, string>
  versions!: Table<DesignVersion, string>
  personalFurniture!: Table<PersonalFurniture, string>

  constructor() {
    super('rattibha')
    this.version(1).stores({
      users: 'id, &email',
      projects: 'id, userId, updatedAt',
      versions: 'id, projectId, createdAt',
      personalFurniture: 'id, userId, createdAt',
    })
  }
}

export const db = new RattibhaDB()
