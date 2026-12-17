import { ArrowLeft, Box, Compass, Moon, Ruler, Sparkles, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '../components/AppShell'
import { useTheme } from '../components/theme'
import { IconButton } from '../components/ui'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'

/** A small isometric room drawn in SVG: it shows the idea, it is not a claim about real data. */
function HeroRoom() {
  return (
    <svg viewBox="0 0 460 360" className="h-full w-full" aria-label="رسم توضيحي لأوضة ثلاثية الأبعاد">
      <defs>
        <linearGradient id="floor" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#D9C7AC" />
          <stop offset="1" stopColor="#C2AC8C" />
        </linearGradient>
        <linearGradient id="wallA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F7F3EA" />
          <stop offset="1" stopColor="#E8E0D2" />
        </linearGradient>
        <linearGradient id="wallB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#EDE6D8" />
          <stop offset="1" stopColor="#DCD1BE" />
        </linearGradient>
      </defs>

      {/* floor */}
      <polygon points="70,250 250,340 400,265 220,178" fill="url(#floor)" />
      {/* back walls */}
      <polygon points="70,250 220,178 220,50 70,120" fill="url(#wallA)" />
      <polygon points="220,178 400,265 400,135 220,50" fill="url(#wallB)" />
      {/* window on right wall */}
      <polygon points="290,196 372,236 372,158 290,118" fill="#CFE3EC" opacity="0.9" />
      <polygon points="290,196 372,236 372,158 290,118" fill="none" stroke="#9FB6C2" strokeWidth="3" />

      {/* rug */}
      <polygon points="150,272 258,326 330,290 222,238" fill="#B99E80" opacity="0.85" />
      {/* bed */}
      <g>
        <polygon points="118,236 190,272 262,236 190,200" fill="#EFE9DE" />
        <polygon points="118,236 190,272 190,296 118,260" fill="#D8CFC0" />
        <polygon points="190,272 262,236 262,260 190,296" fill="#C7BCA9" />
        <polygon points="118,236 190,200 190,206 118,242" fill="#F6F1E7" />
        <polygon points="128,224 152,212 176,224 152,236" fill="#FFFFFF" opacity="0.85" />
      </g>
      {/* wardrobe */}
      <g>
        <polygon points="330,150 382,176 382,236 330,210" fill="#B7A28A" />
        <polygon points="330,150 356,137 408,163 382,176" fill="#C9B69E" />
        <polygon points="382,176 408,163 408,223 382,236" fill="#A48F76" />
        <line x1="356" y1="193" x2="356" y2="223" stroke="#8A755C" strokeWidth="2" />
      </g>
      {/* lamp */}
      <g>
        <polygon points="268,214 278,219 268,224 258,219" fill="#3A4757" />
        <line x1="268" y1="219" x2="268" y2="198" stroke="#3A4757" strokeWidth="2.5" />
        <polygon points="258,198 278,198 282,186 254,186" fill="#F2E3C4" />
      </g>
      {/* dimension line */}
      <g stroke="#0F5A49" strokeWidth="1.6" fill="none">
        <line x1="70" y1="268" x2="250" y2="356" />
        <line x1="70" y1="263" x2="70" y2="273" />
        <line x1="250" y1="351" x2="250" y2="361" />
      </g>
      <text x="150" y="322" fontSize="13" fontWeight="700" fill="#0F5A49" transform="rotate(27 150 322)">4.20 م</text>
    </svg>
  )
}

export function Welcome() {
  const { user } = useSession()
  const { theme, setTheme } = useTheme()

  return (
    <div className="min-h-full bg-sand-50 dark:bg-ink-900">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Brand />
        <div className="flex items-center gap-1.5">
          <IconButton label="المظهر" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </IconButton>
          <Link
            to={user ? '/app' : '/auth'}
            className="inline-flex h-10 items-center rounded-xl border border-ink-200 bg-white px-4 text-[13px] font-bold text-ink-700 transition hover:bg-ink-50 dark:border-ink-600 dark:bg-ink-800 dark:text-ink-100"
          >
            {user ? 'مشاريعي' : 'دخول'}
          </Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-4 sm:px-6 lg:grid-cols-2 lg:gap-6 lg:pb-24 lg:pt-10">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[12px] font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
            <Sparkles size={13} />
            {t('welcome.tagline')}
          </span>
          <h1 className="mt-5 text-[34px] font-extrabold leading-[1.35] pb-1 tracking-tight text-ink-900 sm:text-[46px] dark:text-white">
            {t('welcome.title')}
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-500 sm:text-base dark:text-ink-300">
            {t('welcome.sub')}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to={user ? '/app/new' : '/auth?mode=signup'}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-[15px] font-bold text-white shadow-lift transition hover:bg-brand-700 focus-ring"
            >
              {t('welcome.cta')}
              <ArrowLeft size={18} />
            </Link>
            <Link
              to="/auth"
              className="inline-flex h-12 items-center rounded-xl border border-ink-200 bg-white px-5 text-[14px] font-bold text-ink-700 transition hover:bg-ink-50 dark:border-ink-600 dark:bg-ink-800 dark:text-ink-100"
            >
              {t('welcome.login')}
            </Link>
          </div>
          <p className="mt-4 text-[12.5px] text-ink-400 dark:text-ink-400">{t('welcome.footer')}</p>
        </div>

        <div className="relative">
          <div className="absolute -inset-6 -z-10 rounded-[36px] bg-gradient-to-tr from-brand-100/60 via-transparent to-brass-100/50 blur-2xl dark:from-brand-900/30 dark:to-brass-900/20" />
          <div className="surface overflow-hidden rounded-[26px] p-3 shadow-lift">
            <div className="rounded-[18px] bg-gradient-to-b from-[#F4EFE5] to-[#E7DFD0] p-2 dark:from-ink-700 dark:to-ink-800">
              <HeroRoom />
            </div>
            <div className="flex items-center justify-between px-3 py-3 text-[12px] font-semibold text-ink-500 dark:text-ink-300">
              <span className="inline-flex items-center gap-1.5"><Ruler size={14} /> 4.20 × 3.60 م</span>
              <span className="inline-flex items-center gap-1.5"><Box size={14} /> 18.4 م²</span>
              <span className="inline-flex items-center gap-1.5"><Compass size={14} /> 3D</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-3 sm:px-6">
        {[
          { icon: Ruler, title: t('welcome.f1t'), body: t('welcome.f1d') },
          { icon: Box, title: t('welcome.f2t'), body: t('welcome.f2d') },
          { icon: Compass, title: t('welcome.f3t'), body: t('welcome.f3d') },
        ].map((f) => (
          <div key={f.title} className="surface rounded-2xl p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200">
              <f.icon size={19} />
            </div>
            <h3 className="text-[15px] font-bold text-ink-800 dark:text-ink-50">{f.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-400 dark:text-ink-300">{f.body}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
