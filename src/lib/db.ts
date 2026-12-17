import Dexie, { type Table } from 'dexie'
import type { DesignVersion, PersonalFurniture, Project, ScanPhoto, User } from './types'

export class RattibhaDB extends Dexie {
  users!: Table<User, string>
  projects!: Table<Project, string>
  versions!: Table<DesignVersion, string>
  personalFurniture!: Table<PersonalFurniture, string>
  scans!: Table<ScanPhoto, string>

  constructor() {
    super('rattibha')
    this.version(1).stores({
      users: 'id, &email',
      projects: 'id, userId, updatedAt',
      versions: 'id, projectId, createdAt',
      personalFurniture: 'id, userId, createdAt',
    })
    // v2 adds the pictures taken by the guided room scan
    this.version(2).stores({
      scans: 'id, projectId',
    })
  }
}

export const db = new RattibhaDB()
