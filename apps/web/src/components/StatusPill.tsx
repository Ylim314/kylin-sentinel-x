import type { ReactNode } from 'react'
import type { Tone } from '../services/presentation'

const toneClasses: Record<Tone, string> = {
  green: 'border-green-200 bg-green-50 text-green-800',
  cyan: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  amber: 'border-amber-200 bg-amber-50 text-amber-900',
  red: 'border-red-200 bg-red-50 text-red-900',
  blue: 'border-blue-200 bg-blue-50 text-blue-800',
  slate: 'border-sentinel-line bg-slate-50 text-sentinel-muted'
}

export function StatusPill({ tone = 'slate', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span
      className={`inline-flex h-7 max-w-full items-center rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap ${toneClasses[tone]}`}
      title={title}
    >
      {children}
    </span>
  )
}
