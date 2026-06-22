import { Clipboard } from 'lucide-react'
import { copyText, safeText } from '../utils/format'

export function TraceCopy({ value, label = '复制 Trace ID' }: { value: string; label?: string }) {
  const text = safeText(value, '等待生成')
  const disabled = text === '等待生成'
  return (
    <span className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-md border border-sentinel-line bg-slate-50 px-2 align-middle">
      <span className="min-w-0 truncate font-mono text-xs text-sentinel-ink" title={text}>
        {text}
      </span>
      <button
        type="button"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sentinel-muted transition hover:bg-white hover:text-sentinel-cyan disabled:opacity-40"
        onClick={() => void copyText(text)}
        aria-label={label}
        title={label}
        disabled={disabled}
      >
        <Clipboard size={13} />
      </button>
    </span>
  )
}
