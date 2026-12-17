import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { OfflineBadge } from './components/OfflineBadge'
import { ThemeProvider } from './components/theme'
import { Spinner } from './components/ui'
import { SessionProvider, useSession } from './lib/session'
import { Auth } from './screens/Auth'
import { Dashboard } from './screens/Dashboard'
import { NewProject } from './screens/NewProject'
import { Scan } from './screens/Scan'
import { Settings } from './screens/Settings'
import { Welcome } from './screens/Welcome'

// the editor and the 3D share viewer carry three.js; keep them out of the first load
const Library = lazy(() => import('./screens/Library').then((m) => ({ default: m.Library })))
const EditorScreen = lazy(() => import('./screens/EditorScreen').then((m) => ({ default: m.EditorScreen })))
const ShareView = lazy(() => import('./screens/ShareView').then((m) => ({ default: m.ShareView })))

function RequireUser({ children }: { children: React.ReactNode }) {
  const { user, ready } = useSession()
  const location = useLocation()
  if (!ready) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-ink-400">
        <Spinner />
      </div>
    )
  }
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

export default function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/s/:token" element={<Suspense fallback={<div className="flex min-h-[70vh] items-center justify-center text-ink-400"><Spinner /></div>}><ShareView /></Suspense>} />
          <Route path="/app" element={<RequireUser><AppShell /></RequireUser>}>
            <Route index element={<Dashboard />} />
            <Route path="new" element={<NewProject />} />
            <Route path="new/scan" element={<Scan />} />
            <Route path="library" element={<Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-ink-400"><Spinner /></div>}><Library /></Suspense>} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="/app/p/:id" element={<RequireUser><Suspense fallback={<div className="flex min-h-[70vh] items-center justify-center text-ink-400"><Spinner /></div>}><EditorScreen /></Suspense></RequireUser>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <OfflineBadge />
      </SessionProvider>
    </ThemeProvider>
  )
}
