/* رتّبها — service worker: keeps the app working with no connection */
const VERSION = 'rattibha-v1'
const scope = self.registration.scope
const SHELL = [scope, scope + 'manifest.webmanifest', scope + 'icon-192.png', scope + 'icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION)
    // the shell is best-effort: a missing icon must not break the install
    await Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  if (!req.url.startsWith(scope)) return

  // pages: network first, then whatever shell we cached
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req)
        const cache = await caches.open(VERSION)
        cache.put(scope, fresh.clone())
        return fresh
      } catch {
        const cache = await caches.open(VERSION)
        return (await cache.match(req)) || (await cache.match(scope)) || Response.error()
      }
    })())
    return
  }

  // everything else (js, css, fonts, images): cache first, then fill the cache
  event.respondWith((async () => {
    const cache = await caches.open(VERSION)
    const hit = await cache.match(req)
    if (hit) return hit
    try {
      const fresh = await fetch(req)
      if (fresh && fresh.ok) cache.put(req, fresh.clone())
      return fresh
    } catch {
      return Response.error()
    }
  })())
})
