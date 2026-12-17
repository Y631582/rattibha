import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { currentUser, logout as doLogout } from './auth'
import type { User } from './types'

interface SessionValue {
  user: User | null
  ready: boolean
  refresh: () => Promise<void>
  signOut: () => void
}

const Ctx = createContext<SessionValue>({ user: null, ready: false, refresh: async () => {}, signOut: () => {} })

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    const u = await currentUser()
    setUser(u)
    setReady(true)
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const signOut = useCallback(() => {
    doLogout()
    setUser(null)
  }, [])

  return <Ctx.Provider value={{ user, ready, refresh, signOut }}>{children}</Ctx.Provider>
}

export const useSession = () => useContext(Ctx)
