import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { CheckCircle2, Clipboard, ExternalLink } from 'lucide-react'
import type { RiskLevel } from '../types'
import { copyText, safeText } from '../utils/format'
import { riskText } from '../utils/format'

export function Panel({
  title,
  icon: Icon,
  children,
  action,
  subtitle,
  className = ''
}: {
  title: string
  icon?: LucideIcon
  children: ReactNode
  action?: ReactNode
  subtitle?: string
  className?: string
}) {
  return (
    <section className={`rounded-lg border border-sentinel-line bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {Icon ? <Icon size={18} className="shrink-0 text-sentinel-cyan" /> : null}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-sentinel-ink">{title}</h2>
            {subtitle ? <div className="mt-0.5 truncate text-xs text-sentinel-muted">{subtitle}</div> : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function IconButton({
  label,
  icon: Icon,
  onClick,
  disabled = false,
  tone = 'default'
}: {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'primary' | 'danger'
}) {
  const toneClass = {
    default: 'border-sentinel-line bg-white text-sentinel-ink hover:border-sentinel-cyan hover:text-sentinel-cyan',
    primary: 'border-sentinel-cyan bg-sentinel-cyan text-white hover:bg-teal-700',
    danger: 'border-red-200 bg-red-50 text-red-800 hover:border-red-300 hover:bg-red-100'
  }[tone]
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${toneClass}`}
      title={label}
      aria-label={label}
    >
      <Icon size={17} />
      <span className="truncate">{label}</span>
    </button>
  )
}

export function CopyableMono({ value, label = '复制' }: { value: string; label?: string }) {
  const text = safeText(value, '等待生成')
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border border-sentinel-line bg-slate-50 px-2 py-1 align-middle">
      <span className="min-w-0 truncate font-mono text-xs text-sentinel-ink" title={text}>
        {text}
      </span>
      <button
        type="button"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sentinel-muted hover:bg-white hover:text-sentinel-cyan"
        onClick={() => void copyText(text)}
        aria-label={label}
        title={label}
      >
        <Clipboard size={13} />
      </button>
    </span>
  )
}

export function MetricCard({
  title,
  value,
  suffix,
  tone,
  detail
}: {
  title: string
  value: string | number
  suffix?: string
  tone: 'green' | 'cyan' | 'amber' | 'red' | 'blue'
  detail: string
}) {
  const tones = {
    green: 'text-sentinel-green',
    cyan: 'text-sentinel-cyan',
    amber: 'text-sentinel-amber',
    red: 'text-sentinel-red',
    blue: 'text-blue-700'
  }
  return (
    <div className="flex min-h-[78px] items-center justify-between gap-3 rounded-lg border border-sentinel-line bg-white px-4 py-3 shadow-sm">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-sentinel-ink" title={title}>
          {title}
        </div>
        <div className="mt-1 truncate text-xs text-sentinel-muted" title={detail}>
          {detail}
        </div>
      </div>
      <div className={`flex shrink-0 items-baseline gap-1 text-2xl font-semibold leading-none ${tones[tone]}`}>
        <span className="max-w-[86px] truncate">{safeText(value)}</span>
        {suffix ? <span className="text-xs font-medium text-sentinel-muted">{suffix}</span> : null}
      </div>
    </div>
  )
}

export function EvidenceCard({
  icon: Icon,
  title,
  primary,
  secondary,
  tone = 'green',
  children
}: {
  icon: LucideIcon
  title: string
  primary: string
  secondary: string
  tone?: 'green' | 'cyan' | 'amber' | 'red'
  children?: ReactNode
}) {
  const toneClass = {
    green: 'bg-green-50 text-sentinel-green border-green-200',
    cyan: 'bg-cyan-50 text-sentinel-cyan border-cyan-200',
    amber: 'bg-amber-50 text-sentinel-amber border-amber-200',
    red: 'bg-red-50 text-sentinel-red border-red-200'
  }[tone]
  return (
    <div className="rounded-lg border border-sentinel-line bg-white p-5 shadow-sm">
      <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-lg border ${toneClass}`}>
        <Icon size={21} />
      </div>
      <div className="text-sm text-sentinel-muted">{title}</div>
      <div className="mt-2 min-w-0 truncate text-base font-semibold text-sentinel-ink" title={primary}>
        {primary}
      </div>
      <div className="mt-2 text-sm leading-6 text-sentinel-muted">{secondary}</div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  )
}

export function StatusTag({ tone, children }: { tone: 'green' | 'cyan' | 'amber' | 'red' | 'blue' | 'slate'; children: ReactNode }) {
  const classes = {
    green: 'border-green-200 bg-green-50 text-green-800',
    cyan: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    red: 'border-red-200 bg-red-50 text-red-900',
    blue: 'border-blue-200 bg-blue-50 text-blue-800',
    slate: 'border-sentinel-line bg-slate-50 text-sentinel-muted'
  }
  return <span className={`inline-flex min-h-7 max-w-full items-center rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${classes[tone]}`}>{children}</span>
}

export function RiskPill({ risk, showCode = false }: { risk: RiskLevel; showCode?: boolean }) {
  const classes = {
    low: 'bg-green-50 text-sentinel-green border-green-200',
    medium: 'bg-amber-50 text-sentinel-amber border-amber-200',
    high: 'bg-red-50 text-sentinel-red border-red-200',
    critical: 'bg-red-100 text-red-900 border-red-300'
  }
  return <span className={`inline-flex min-h-7 items-center rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${classes[risk]}`}>{showCode ? risk : riskText(risk)}</span>
}

export function Flag({ label, active }: { label: string; active: boolean }) {
  return (
    <span className={`inline-flex min-h-7 items-center rounded-lg border px-2 text-xs whitespace-nowrap ${active ? 'border-cyan-200 bg-cyan-50 text-cyan-900' : 'border-sentinel-line bg-slate-50 text-sentinel-muted'}`}>
      {label}
    </span>
  )
}

export function ValidationItem({ label, value, pass }: { label: string; value: string; pass: boolean }) {
  return (
    <div className="min-h-[84px] rounded-lg border border-sentinel-line bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 truncate pr-1 text-sm font-semibold leading-5 text-sentinel-ink" title={label}>{label}</div>
        {pass ? <CheckCircle2 className="shrink-0 text-sentinel-green" size={18} /> : <ExternalLink className="shrink-0 text-sentinel-amber" size={18} />}
      </div>
      <div className="mt-2 truncate font-mono text-xs text-sentinel-muted" title={value}>
        {value}
      </div>
    </div>
  )
}

export function Info({ label, value }: { label: string; value: string | number | boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-sentinel-muted">{label}</div>
      <div className="mt-1 min-w-0 truncate text-sm font-medium text-sentinel-ink" title={safeText(value)}>
        {safeText(value)}
      </div>
    </div>
  )
}

export function EmptyState({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-sentinel-line bg-slate-50 p-4 text-sm leading-6 text-sentinel-muted">{text}</div>
}

export function SourceNote({ children }: { children: ReactNode }) {
  return <div className="mt-2 truncate text-xs text-sentinel-muted" title={typeof children === 'string' ? children : undefined}>来源：{children}</div>
}
