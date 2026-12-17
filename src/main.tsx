import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles.css'

// offline: the service worker keeps the app usable with no connection.
// Inside the Android wrapper the page is served from https://localhost, where a
// service worker can pin a stale shell and leave the app on a white screen after
// an update, so it is registered on the web only. Any worker a previous build left
// behind in the wrapper is removed.
const nativeShell = typeof window !== 'undefined' &&
  Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  if (nativeShell) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {})
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
        // no offline support on this browser; the app still works online
      })
    })
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
