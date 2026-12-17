import { WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

/** A small honest badge: says when the app is running without a connection. */
export function OfflineBadge() {
  const [offline, setOffline] = useState(!navigator.onLine)

  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  if (!offline) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-3">
      <p className="flex items-center gap-1.5 rounded-full bg-ink-900/90 px-3 py-1.5 text-[11.5px] font-bold text-white shadow-lift backdrop-blur dark:bg-ink-100/90 dark:text-ink-900">
        <WifiOff size={13} /> مفيش نت — التطبيق شغال من النسخة المحفوظة على جهازك
      </p>
    </div>
  )
}
