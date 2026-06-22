import type { AuditEvent } from '../types'
import { executionModeText, formatDateTime, safeText, stepLabel, toolTitle } from '../utils/format'
import { EmptyState, RiskPill } from './ui'
import { TraceCopy } from './TraceCopy'

export function AuditTimeline({ events, compact = false }: { events: AuditEvent[]; compact?: boolean }) {
  if (!events.length) {
    return <EmptyState text="暂无审计事件；运行 Agent 或加载 Trace ID 后显示。" />
  }

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {events.map((event) => (
        <div key={event.event_id} className={`grid gap-3 rounded-lg border border-sentinel-line bg-white ${compact ? 'p-3' : 'p-4'} lg:grid-cols-[132px_minmax(0,1fr)_minmax(220px,auto)]`}>
          <div className="flex items-center gap-2">
            <RiskPill risk={event.risk_level} />
            <span className="text-xs text-sentinel-muted">{formatDateTime(event.timestamp)}</span>
          </div>
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-sentinel-ink" title={stepLabel(event.agent_step)}>
                {stepLabel(event.agent_step)}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-sentinel-muted">{executionModeText(event.execution_mode)}</span>
              {event.tool_name ? <span className="truncate text-xs font-medium text-sentinel-cyan">{toolTitle(event.tool_name)}</span> : null}
            </div>
            <div className="mt-1 truncate text-sm text-sentinel-muted" title={safeText(event.result_summary)}>
              {safeText(event.result_summary)}
            </div>
          </div>
          <div className="min-w-0 justify-self-start lg:justify-self-end">
            <TraceCopy value={event.trace_id} />
          </div>
        </div>
      ))}
    </div>
  )
}
