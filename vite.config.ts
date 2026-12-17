import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server runs at the root; the published build lives under /rattibha/
// on GitHub Pages, and the router picks its basename up from import.meta.env.BASE_URL.
// The Android wrapper serves the same build from its own root, so BUILD_TARGET=app
// switches the base to '/' for that build only.
declare const process: { env: Record<string, string | undefined> }
const forApp = process.env.BUILD_TARGET === 'app'
export default defineConfig(({ command }) => ({
  base: command === 'build' ? (forApp ? '/' : '/rattibha/') : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173 },
}))
