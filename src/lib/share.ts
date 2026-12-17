import type { DesignState, RoomSpec } from './types'

export interface SharePayload {
  v: 1
  name: string
  room: RoomSpec
  design: DesignState
}

const toB64Url = (bytes: Uint8Array): string => {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromB64Url = (s: string): Uint8Array => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function squeeze(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    const buf = await new Response(stream).arrayBuffer()
    return new Uint8Array(buf)
  } catch {
    return null
  }
}

async function unsqueeze(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('no-inflate')
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buf = await new Response(stream).arrayBuffer()
  return new Uint8Array(buf)
}

/**
 * The whole design goes into the link itself: no server, nothing uploaded, and
 * nothing about the user in it. `z` marks a compressed payload so an older or
 * different browser can still fall back to the plain one.
 */
export async function encodeShare(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload))
  const packed = await squeeze(json)
  return packed ? `z${toB64Url(packed)}` : `p${toB64Url(json)}`
}

/**
 * Read the token out of something a person pasted: a full link, a link with
 * junk around it, or the bare token. Anything else is not a share link.
 */
export function shareTokenFrom(text: string): string | null {
  const s = text.trim()
  if (!s) return null
  const fromLink = s.match(/\/s\/([A-Za-z0-9_-]{16,})/)
  if (fromLink) return fromLink[1]
  if (/^[zp][A-Za-z0-9_-]{16,}$/.test(s)) return s
  return null
}

export async function decodeShare(token: string): Promise<SharePayload | null> {
  try {
    const kind = token[0]
    const body = token.slice(1)
    const raw = fromB64Url(body)
    const json = kind === 'z' ? await unsqueeze(raw) : raw
    const parsed = JSON.parse(new TextDecoder().decode(json)) as SharePayload
    if (!parsed || parsed.v !== 1 || !parsed.room || !parsed.design) return null
    if (!Array.isArray(parsed.design.furniture)) return null
    return parsed
  } catch {
    return null
  }
}

export function shareUrl(token: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}s/${token}`
}
