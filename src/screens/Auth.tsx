import { ArrowRight, Lock, Mail, User as UserIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Brand } from '../components/AppShell'
import { Button, Field, Input } from '../components/ui'
import { login, register } from '../lib/auth'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'

const errorText: Record<string, string> = {
  EMAIL_TAKEN: t('auth.errEmailTaken'),
  WEAK_PASSWORD: t('auth.errWeak'),
  NO_ACCOUNT: t('auth.errNoAccount'),
  BAD_PASSWORD: t('auth.errBadPassword'),
}

export function Auth() {
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') === 'signup' ? 'signup' : 'login'
  const navigate = useNavigate()
  const { refresh } = useSession()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t('auth.errEmail'))
    if (mode === 'signup' && !name.trim()) return setError(t('auth.errName'))
    if (password.length < 6) return setError(t('auth.errWeak'))
    setBusy(true)
    try {
      if (mode === 'signup') await register(name, email, password)
      else await login(email, password)
      await refresh()
      navigate('/app', { replace: true })
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ERROR'
      setError(errorText[code] ?? t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-sand-50 dark:bg-ink-900">
      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/"><Brand /></Link>
        <Link to="/" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-500 hover:text-ink-700 dark:text-ink-300">
          الرئيسية
          <ArrowRight size={15} />
        </Link>
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-4 pb-16 sm:px-6 lg:grid-cols-[1fr_420px]">
        <div className="hidden lg:block">
          <h2 className="text-3xl font-extrabold leading-snug text-ink-900 dark:text-white">
            أوضتك على الورق،
            <br />
            قبل ما تتحرك أي حاجة.
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-500 dark:text-ink-300">
            حسابك ومشاريعك محفوظين على جهازك. تقدر تدخل وتكمّل من أي وقت، من غير سيرفر ولا اشتراك.
          </p>
          <ul className="mt-6 space-y-2.5 text-[13.5px] text-ink-600 dark:text-ink-300">
            {['أبعاد بالمتر والسنتيمتر', 'محرر ثلاثي الأبعاد بتحكم كامل', 'حساب المساحة والتداخل تلقائي'].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-brass-400" />
                {x}
              </li>
            ))}
          </ul>
        </div>

        <div className="surface w-full rounded-2xl p-6 shadow-lift sm:p-7">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 dark:bg-ink-700/60">
            {(['login', 'signup'] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setParams(m === 'signup' ? { mode: 'signup' } : {}); setError('') }}
                className={`rounded-lg py-2 text-[13.5px] font-bold transition ${mode === m ? 'bg-white text-ink-800 shadow-sm dark:bg-ink-800 dark:text-ink-50' : 'text-ink-500 dark:text-ink-300'}`}
              >
                {m === 'login' ? t('auth.login') : t('auth.signup')}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <Field label={t('auth.name')}>
                <div className="relative">
                  <UserIcon size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-ink-300" />
                  <Input className="ps-9" value={name} onChange={(e) => setName(e.target.value)} placeholder="يوسف" autoComplete="name" />
                </div>
              </Field>
            )}
            <Field label={t('auth.email')}>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-ink-300" />
                <Input className="ps-9" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" dir="ltr" />
              </div>
            </Field>
            <Field label={t('auth.password')}>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-ink-300" />
                <Input className="ps-9" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} dir="ltr" />
              </div>
            </Field>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? t('common.loading') : mode === 'signup' ? t('auth.create') : t('auth.signin')}
            </Button>
          </form>

          <p className="mt-4 text-center text-[12px] leading-relaxed text-ink-400 dark:text-ink-400">
            {t('auth.localNote')}
          </p>
        </div>
      </div>
    </div>
  )
}
