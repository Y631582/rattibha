import { db } from './db'
import type { User } from './types'
import { uid } from './geometry'

const SESSION_KEY = 'rattibha.session'

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomHex(bytes = 16): string {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function hash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 120_000, hash: 'SHA-256' },
    key, 256,
  )
  return toHex(bits)
}

const COLORS = ['#0F5A49', '#8A5A38', '#3C4652', '#7C5F2E', '#2F5D7C', '#6B4A6B']

export async function register(name: string, email: string, password: string): Promise<User> {
  const mail = email.trim().toLowerCase()
  const exists = await db.users.where('email').equals(mail).first()
  if (exists) throw new Error('EMAIL_TAKEN')
  if (password.length < 6) throw new Error('WEAK_PASSWORD')
  const salt = randomHex()
  const user: User = {
    id: uid('usr'),
    name: name.trim() || mail.split('@')[0],
    email: mail,
    salt,
    passwordHash: await hash(password, salt),
    createdAt: Date.now(),
    avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)],
  }
  await db.users.add(user)
  localStorage.setItem(SESSION_KEY, user.id)
  return user
}

export async function login(email: string, password: string): Promise<User> {
  const mail = email.trim().toLowerCase()
  const user = await db.users.where('email').equals(mail).first()
  if (!user) throw new Error('NO_ACCOUNT')
  const h = await hash(password, user.salt)
  if (h !== user.passwordHash) throw new Error('BAD_PASSWORD')
  localStorage.setItem(SESSION_KEY, user.id)
  return user
}

export function logout() {
  localStorage.removeItem(SESSION_KEY)
}

export async function currentUser(): Promise<User | null> {
  const id = localStorage.getItem(SESSION_KEY)
  if (!id) return null
  const u = await db.users.get(id)
  return u ?? null
}

export async function updateUser(id: string, patch: Partial<Pick<User, 'name' | 'avatarColor'>>) {
  await db.users.update(id, patch)
}

export async function changePassword(id: string, password: string) {
  if (password.length < 6) throw new Error('WEAK_PASSWORD')
  const salt = randomHex()
  await db.users.update(id, { salt, passwordHash: await hash(password, salt) })
}

export function sessionUserId(): string | null {
  return localStorage.getItem(SESSION_KEY)
}
