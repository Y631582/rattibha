import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server runs at the root; the published build lives under /rattibha/
// on GitHub Pages, and the router picks its basename up from import.meta.env.BASE_URL.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/rattibha/' : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173 },
}))
