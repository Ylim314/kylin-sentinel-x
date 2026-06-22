import { FileText } from 'lucide-react'
import type { AuditEvent, TraceSummary } from '../types'
import { formatDateTime, jsonText, safeText, stepLabel, toolTitle, executionModeText, taskTypeText } from '../utils/format'
import { CopyableMono, EmptyState, IconButton, Info, RiskPill } from './ui'

export function Timeline({ events, compact = false }: { events: AuditEvent[]; compact?: boolean }) {
  if (!events.length) {
    return <EmptyState text="暂无审计事件；运行 Agent 或加载 Trace ID 后显示。" />
  }
  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {events.map((event) => (
        <div key={event.event_id} className={`rounded-lg border border-sentinel-line bg-white ${compact ? 'p-3' : 'p-4'}`}>
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(220px,0.5fr)]">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <RiskPill risk={event.risk_level} />
              <span className="truncate font-medium text-sentinel-ink">{stepLabel(event.agent_step)}</span>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-sentinel-muted">{executionModeText(event.execution_mode)}</span>
              {event.tool_name ? <span className="truncate text-xs font-medium text-sentinel-cyan">{toolTitle(event.tool_name)}</span> : null}
            </div>
            <div className="flex min-w-0 items-center justify-start gap-2 lg:justify-end">
              <CopyableMono value={event.trace_id} label="复制 Trace ID" />
              <span className="shrink-0 text-xs text-sentinel-muted">{formatDateTime(event.timestamp)}</span>
            </div>
          </div>
          <div className="mt-2 truncate text-sm text-sentinel-muted" title={safeText(event.result_summary)}>
            {safeText(event.result_summary)}
          </div>
        </div>
      ))}
    </div>
  )
}

export function TraceDetail({
  summary,
  events,
  generateReport
}: {
  summary: TraceSummary | null
  events: AuditEvent[]
  generateReport: (traceId: string) => void
}) {
  const resolvedSummary = summary || buildLocalTraceSummary(events)
  const traceId = resolvedSummary?.traceId || events[0]?.trace_id || ''
  const planEvents = events.filter((event) => ['Intent Recognition', 'Plan Generation', 'OS Observation'].includes(event.agent_step))
  const policyEvents = events.filter((event) => event.agent_step === 'Policy Check')
  const toolEvents = events.filter((event) => event.tool_name)
  const blockedEvents = events.filter((event) => event.execution_mode === 'blocked' || event.policy_result?.allow === false)
  const rollbackEvents = events.filter((event) => event.agent_step === 'Rollback Plan' || jsonText(event.evidence).includes('rollback_plan'))
  const reportEvents = events.filter((event) => event.agent_step === 'Audit Report' || event.execution_mode === 'report')

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Info label="Trace ID" value={traceId} />
        <Info label="任务类型" value={taskTypeText(resolvedSummary?.taskType || events[0]?.task_type || '')} />
        <Info label="用户输入" value={safeText(resolvedSummary?.instruction || events[0]?.user_instruction)} />
        <Info label="策略结果" value={resolvedSummary?.policyText || '已记录'} />
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyableMono value={traceId} label="复制 Trace ID" />
        <IconButton label="生成报告" icon={FileText} onClick={() => generateReport(traceId)} disabled={!traceId} />
      </div>
      <TraceSection title="Agent 计划" events={planEvents} />
      <TraceSection title="策略校验" events={policyEvents} />
      <TraceSection title="工具调用" events={toolEvents} />
      <TraceSection title="执行结果" events={events.filter((event) => event.result_summary)} />
      <TraceSection title="高危拦截" events={blockedEvents} emptyText="该 Trace 未触发高危拦截。" />
      <TraceSection title="回滚方案" events={rollbackEvents} emptyText="该 Trace 未生成回滚方案。" />
      <TraceSection title="报告生成" events={reportEvents} emptyText="尚未记录报告事件，可点击生成报告。" />
    </div>
  )
}

function TraceSection({ title, events, emptyText = '暂无记录。' }: { title: string; events: AuditEvent[]; emptyText?: string }) {
  return (
    <div className="rounded-lg border border-sentinel-line bg-slate-50 p-3">
      <div className="mb-2 text-sm font-semibold text-sentinel-ink">{title}</div>
      {events.length ? (
        <div className="space-y-2">
          {events.slice(0, 5).map((event) => (
            <div key={event.event_id} className="rounded-lg bg-white p-3 text-xs leading-5">
              <div className="font-semibold text-sentinel-ink">
                {stepLabel(event.agent_step)} · {executionModeText(event.execution_mode)} · {toolTitle(event.tool_name)}
              </div>
              <div className="mt-1 text-sentinel-muted">{safeText(event.result_summary)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-sentinel-muted">{emptyText}</div>
      )}
    </div>
  )
}

function buildLocalTraceSummary(events: AuditEvent[]): TraceSummary | null {
  if (!events.length) return null
  const sorted = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp))
  const blocked = sorted.some((event) => event.execution_mode === 'blocked' || event.policy_result?.allow === false)
  return {
    traceId: sorted[0].trace_id,
    events: sorted,
    latest: sorted[sorted.length - 1],
    instruction: sorted[0].user_instruction,
    taskType: sorted[0].task_type,
    riskLevel: sorted[0].risk_level,
    executionModes: Array.from(new Set(sorted.map((event) => event.execution_mode))),
    tools: Array.from(new Set(sorted.map((event) => event.tool_name).filter((tool): tool is string => Boolean(tool)))),
    blocked,
    reportReady: sorted.some((event) => event.agent_step === 'Audit Report' || event.execution_mode === 'report'),
    policyText: blocked ? '已拦截' : '已通过'
  }
}
