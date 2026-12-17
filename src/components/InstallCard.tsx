import { Download, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card } from './ui'

interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Install card: a real prompt where the browser offers one, plain steps where it does not. */
export function InstallCard() {
  const [evt, setEvt] = useState<InstallEvent | null>(null)
  const [done, setDone] = useState(false)
  const [ios, setIos] = useState(false)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvt(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', () => setDone(true))
    const ua = navigator.userAgent
    setIos(/iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua))
    // already running from the home screen
    if (window.matchMedia('(display-mode: standalone)').matches) setDone(true)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  return (
    <Card className="space-y-2 p-4">
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink-800 dark:text-ink-50">
        <Smartphone size={15} /> ثبّت رتّبها على الموبايل
      </p>
      {done ? (
        <p className="text-[12px] text-ink-500 dark:text-ink-300">التطبيق متثبّت وبيشتغل من الشاشة الرئيسية.</p>
      ) : (
        <>
          <p className="text-[12px] leading-relaxed text-ink-500 dark:text-ink-300">
            بيفتح زي أي تطبيق من غير شريط المتصفح، وبيشتغل من غير نت بعد أول فتحة. مشروعك محفوظ على جهازك.
          </p>
          {evt ? (
            <Button
              size="sm"
              onClick={async () => {
                await evt.prompt()
                const choice = await evt.userChoice
                if (choice.outcome === 'accepted') setDone(true)
                setEvt(null)
              }}
            >
              <Download size={14} /> ثبّت التطبيق
            </Button>
          ) : ios ? (
            <p className="rounded-lg bg-ink-50 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-ink-600 dark:bg-ink-800 dark:text-ink-200">
              على الآيفون: دوس زرار المشاركة في سفاري، وبعدين «إضافة إلى الشاشة الرئيسية».
            </p>
          ) : (
            <p className="rounded-lg bg-ink-50 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-ink-600 dark:bg-ink-800 dark:text-ink-200">
              من قائمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». لو مش ظاهر، التطبيق متثبّت خلاص أو المتصفح مش بيدعم التثبيت.
            </p>
          )}
        </>
      )}
    </Card>
  )
}
