import type { Tone } from '../services/presentation'

const valueClasses: Record<Tone, string> = {
  green: 'text-sentinel-green',
  cyan: 'text-sentinel-cyan',
  amber: 'text-sentinel-amber',
  red: 'text-sentinel-red',
  blue: 'text-blue-700',
  slate: 'text-sentinel-ink'
}

export function MetricInlineCard({
  label,
  value,
  detail,
  tone = 'slate'
}: {
  label: string
  value: string
  detail: string
  tone?: Tone
}) {
  return (
    <div className="flex min-h-[64px] min-w-0 items-center justify-between gap-3 rounded-lg border border-sentinel-line bg-white px-4 py-3 shadow-sm">
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-sentinel-muted" title={label}>
          {label}
        </div>
        <div className="mt-1 truncate text-xs text-sentinel-muted/85" title={detail}>
          {detail}
        </div>
      </div>
      <div className={`shrink-0 whitespace-nowrap text-lg font-semibold leading-none ${valueClasses[tone]}`} title={value}>
        {value}
      </div>
    </div>
  )
}
