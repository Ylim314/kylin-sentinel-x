import type { ReactNode } from 'react'

export function PageToolbar({ conclusion, children }: { conclusion: string; children?: ReactNode }) {
  return (
    <section className="flex min-h-11 flex-col justify-center gap-2 rounded-lg border border-sentinel-line bg-white px-4 py-2 shadow-sm md:flex-row md:items-center md:justify-between">
      <div className="min-w-0 truncate text-sm font-semibold text-sentinel-ink" title={conclusion}>
        {conclusion}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </section>
  )
}
