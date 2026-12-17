import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ThemeProvider } from './components/theme'
import { Spinner } from './components/ui'
import { SessionProvider, useSession } from './lib/session'
import { Auth } from './screens/Auth'
import { Dashboard } from './screens/Dashboard'
import { EditorScreen } from './screens/EditorScreen'
import { Library } from './screens/Library'
import { NewProject } from './screens/NewProject'
import { Scan } from './screens/Scan'
import { ShareView } from './screens/ShareView'
import { Settings } from './screens/Settings'
import { Welcome } from './screens/Welcome'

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
          <Route path="/s/:token" element={<ShareView />} />
          <Route path="/app" element={<RequireUser><AppShell /></RequireUser>}>
            <Route index element={<Dashboard />} />
            <Route path="new" element={<NewProject />} />
            <Route path="new/scan" element={<Scan />} />
            <Route path="library" element={<Library />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="/app/p/:id" element={<RequireUser><EditorScreen /></RequireUser>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessionProvider>
    </ThemeProvider>
  )
}
