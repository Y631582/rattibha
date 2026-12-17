import clsx from 'clsx'
import { Home, LibraryBig, LogOut, Moon, Plus, Settings as SettingsIcon, Sun } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'
import { useTheme } from './theme'
import { IconButton } from './ui'

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#0F5A49" />
      <path d="M10 13.5h9.5a5.5 5.5 0 0 1 0 11H10z" fill="none" stroke="#F3EFE6" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14.5 24.5V29" stroke="#D5A646" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M25 29h5" stroke="#D5A646" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[17px] font-extrabold tracking-tight text-ink-800 dark:text-ink-50">رتّبها</span>
          <span className="mt-0.5 text-[10px] font-semibold tracking-[0.18em] text-brass-500">RATTIBHA</span>
        </span>
      )}
    </span>
  )
}

const navItems = [
  { to: '/app', label: t('nav.dashboard'), icon: Home, end: true },
  { to: '/app/library', label: t('nav.library'), icon: LibraryBig, end: false },
  { to: '/app/settings', label: t('nav.settings'), icon: SettingsIcon, end: false },
]

export function AppShell() {
  const { user, signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <div className="flex min-h-full flex-col bg-sand-50 dark:bg-ink-900">
      <header className="sticky top-0 z-30 border-b border-ink-100 bg-white/85 backdrop-blur-md dark:border-ink-700 dark:bg-ink-900/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to="/app" className="shrink-0"><Brand /></Link>

          <nav className="ms-4 hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => clsx(
                  'rounded-lg px-3 py-2 text-[13.5px] font-semibold transition',
                  isActive
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200'
                    : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800',
                )}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ms-auto flex items-center gap-1.5">
            <IconButton label={theme === 'dark' ? 'نهار' : 'ليل'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
            <Link
              to="/app/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-[13px] font-bold text-white shadow-sm transition hover:bg-brand-700 focus-ring"
            >
              <Plus size={16} />
              <span className="hidden sm:inline">{t('nav.newProject')}</span>
            </Link>
            <div className="ms-1 hidden items-center gap-2 sm:flex">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: user?.avatarColor ?? '#0F5A49' }}
                title={user?.name}
              >
                {user?.name?.slice(0, 1).toUpperCase()}
              </div>
              <IconButton label={t('nav.logout')} onClick={() => { signOut(); navigate('/') }}>
                <LogOut size={17} />
              </IconButton>
            </div>
          </div>
        </div>
      </header>

      <main className={clsx('mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8', location.pathname === '/app' && 'pb-24 md:pb-8')}>
        <Outlet />
      </main>

      {/* mobile nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-ink-700 dark:bg-ink-900/95">
        <div className="grid grid-cols-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => clsx(
                'flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition',
                isActive ? 'text-brand-600 dark:text-brand-300' : 'text-ink-400 dark:text-ink-300',
              )}
            >
              <item.icon size={20} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
