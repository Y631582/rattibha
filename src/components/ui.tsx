import clsx from 'clsx'
import { X } from 'lucide-react'
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'brass'
type Size = 'sm' | 'md' | 'lg'

export function Button({
  variant = 'primary', size = 'md', className, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  const variants: Record<Variant, string> = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-sm disabled:bg-ink-200 disabled:text-ink-400 dark:disabled:bg-ink-700 dark:disabled:text-ink-400',
    secondary: 'bg-white text-ink-800 border border-ink-200 hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-100 dark:border-ink-600 dark:hover:bg-ink-700',
    ghost: 'text-ink-600 hover:bg-ink-100/70 dark:text-ink-200 dark:hover:bg-ink-700/60',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    brass: 'bg-brass-400 text-ink-900 hover:bg-brass-300 shadow-sm',
  }
  const sizes: Record<Size, string> = {
    sm: 'h-9 px-3 text-[13px] rounded-lg gap-1.5',
    md: 'h-11 px-4 text-sm rounded-xl gap-2',
    lg: 'h-12 px-6 text-base rounded-xl gap-2',
  }
  return (
    <button
      className={clsx('inline-flex items-center justify-center font-semibold transition focus-ring disabled:cursor-not-allowed', variants[variant], sizes[size], className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function IconButton({
  label, active, className, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition focus-ring',
        active
          ? 'bg-brand-600 text-white shadow-sm'
          : 'text-ink-500 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return <div className={clsx('surface rounded-2xl', className)} onClick={onClick}>{children}</div>
}

export function Field({
  label, hint, error, children, className,
}: { label?: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      {label && <span className="mb-1.5 block text-[13px] font-semibold text-ink-600 dark:text-ink-200">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-400 dark:text-ink-300">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600 dark:text-red-400">{error}</span>}
    </label>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        'h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-800 placeholder:text-ink-300 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 focus:outline-none',
        'dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100 dark:placeholder:text-ink-500 dark:focus:ring-brand-900',
        className,
      )}
      {...rest}
    />
  )
}

export function NumberInput({
  value, onChange, step = 0.1, min, max, suffix, className,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  suffix?: string
  className?: string
}) {
  return (
    <div className={clsx('relative', className)}>
      <input
        type="number"
        inputMode="decimal"
        className="num h-10 w-full rounded-lg border border-ink-200 bg-white px-2.5 text-sm text-ink-800 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 focus:outline-none dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100 dark:focus:ring-brand-900"
        value={Number.isFinite(value) ? +value.toFixed(3) : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          onChange(Number.isFinite(v) ? v : 0)
        }}
      />
      {suffix && (
        <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-[11px] text-ink-300">
          {suffix}
        </span>
      )}
    </div>
  )
}

export function Select({ value, onChange, children, className }: {
  value: string
  onChange: (v: string) => void
  children: ReactNode
  className?: string
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={clsx(
        'h-10 w-full rounded-lg border border-ink-200 bg-white px-2 text-sm text-ink-800 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 focus:outline-none',
        'dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100',
        className,
      )}
    >
      {children}
    </select>
  )
}

export function Modal({
  open, onClose, title, children, footer, wide,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          'animate-fade-up max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-lift scroll-thin sm:rounded-2xl dark:bg-ink-800',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-md',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold text-ink-800 dark:text-ink-50">{title}</h2>
          <IconButton label="إغلاق" onClick={onClose} className="-me-1 -mt-1"><X size={18} /></IconButton>
        </div>
        <div className="text-sm text-ink-600 dark:text-ink-200">{children}</div>
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'error' | 'brand' }) {
  const tones = {
    neutral: 'bg-ink-100 text-ink-600 dark:bg-ink-700 dark:text-ink-200',
    ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    warn: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    error: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200',
  }
  return <span className={clsx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold', tones[tone])}>{children}</span>
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 px-6 py-14 text-center dark:border-ink-700">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200">{icon}</div>
      <h3 className="text-base font-bold text-ink-800 dark:text-ink-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-400 dark:text-ink-300">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  size?: 'sm' | 'md'
}) {
  return (
    <div className="inline-flex rounded-xl bg-ink-100 p-1 dark:bg-ink-700/60">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'rounded-lg font-semibold transition focus-ring',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
            value === o.value
              ? 'bg-white text-ink-800 shadow-sm dark:bg-ink-800 dark:text-ink-50'
              : 'text-ink-500 hover:text-ink-700 dark:text-ink-300 dark:hover:text-ink-100',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ColorRow({ value, onChange, colors }: { value: string; onChange: (c: string) => void; colors: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          onClick={() => onChange(c)}
          title={c}
          className={clsx('h-7 w-7 rounded-full border transition focus-ring', value.toLowerCase() === c.toLowerCase() ? 'border-ink-800 ring-2 ring-brand-300 dark:border-white' : 'border-ink-200 dark:border-ink-600')}
          style={{ backgroundColor: c }}
        />
      ))}
      <label className="relative ms-1 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-ink-300 text-ink-400 dark:border-ink-600" title="لون مخصص">
        <span className="text-[11px] font-bold">+</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent', className)} />
  )
}
