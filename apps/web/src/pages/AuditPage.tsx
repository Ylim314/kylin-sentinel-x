import { useMemo, useState } from 'react'
import { FileText, GitBranch, Search } from 'lucide-react'
import { AuditRiskBars } from '../charts/SecurityCharts'
import { AuditTimeline } from '../components/AuditTimeline'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { TraceDetail } from '../components/Timeline'
import { CopyableMono, EmptyState, IconButton, Panel, RiskPill, StatusTag } from '../components/ui'
import type { AuditEvent, RiskLevel, TraceSummary } from '../types'
import { formatDateTime, riskText, taskTypeText } from '../utils/format'

const riskFilters: Array<'all' | RiskLevel> = ['all', 'low', 'medium', 'high', 'critical']

export function AuditPage({
  summaries,
  selectedTrace,
  traceEvents,
  traceInput,
  setTraceInput,
  loadTrace,
  selectTrace,
  generateReport,
  loading
}: {
  summaries: TraceSummary[]
  selectedTrace: TraceSummary | null
  traceEvents: AuditEvent[]
  traceInput: string
  setTraceInput: (value: string) => void
  loadTrace: () => void
  selectTrace: (traceId: string) => void
  generateReport: (traceId: string) => void
  loading: boolean
}) {
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all')
  const filteredSummaries = useMemo(
    () => (riskFilter === 'all' ? summaries : summaries.filter((summary) => summary.riskLevel === riskFilter)),
    [riskFilter, summaries]
  )
  const activeEvents = traceEvents.length ? traceEvents : selectedTrace?.events || []
  const activeTraceId = selectedTrace?.traceId || traceInput.trim()

  return (
    <div className="space-y-3">
      <PageToolbar conclusion="Trace ID 将用户任务、策略校验、工具调用和报告生成串成可回放证据链。">
        <StatusPill tone="cyan">Trace 数：{summaries.length}</StatusPill>
        <StatusPill tone={selectedTrace?.blocked ? 'red' : 'green'}>{selectedTrace?.blocked ? '当前 Trace 已拦截' : '审计链可回放'}</StatusPill>
      </PageToolbar>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="Trace 列表与筛选" icon={GitBranch} className="col-span-12 h-[470px] overflow-hidden xl:col-span-3">
          <div className="flex gap-2">
            <input
              value={traceInput}
              onChange={(event) => setTraceInput(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-sentinel-line bg-slate-50 px-3 text-sm outline-none focus:border-sentinel-cyan focus:bg-white"
              placeholder="输入 Trace ID"
            />
            <IconButton label={loading ? '加载中' : '加载 Trace'} icon={Search} onClick={loadTrace} disabled={loading} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {riskFilters.map((risk) => (
              <button
                key={risk}
                type="button"
                onClick={() => setRiskFilter(risk)}
                className={`h-7 rounded-md border px-2 text-xs font-semibold transition ${
                  riskFilter === risk ? 'border-sentinel-cyan bg-cyan-50 text-sentinel-cyan' : 'border-sentinel-line bg-white text-sentinel-muted hover:border-sentinel-cyan'
                }`}
              >
                {risk === 'all' ? '全部风险' : riskText(risk)}
              </button>
            ))}
          </div>
          <AuditRiskBars summaries={summaries} height={118} />
          <div className="mt-2 max-h-[250px] space-y-2 overflow-auto pr-1">
            {filteredSummaries.length ? (
              filteredSummaries.map((summary) => (
                <button
                  key={summary.traceId}
                  type="button"
                  onClick={() => selectTrace(summary.traceId)}
                  aria-label={`选择审计 Trace ${summary.traceId}`}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    selectedTrace?.traceId === summary.traceId ? 'border-sentinel-cyan bg-cyan-50' : 'border-sentinel-line bg-slate-50 hover:border-sentinel-cyan'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <RiskPill risk={summary.riskLevel} />
                    <span className="truncate text-xs text-sentinel-muted">{formatDateTime(summary.latest.timestamp)}</span>
                  </div>
                  <div className="mt-2 truncate text-sm font-semibold text-sentinel-ink" title={taskTypeText(summary.taskType)}>
                    {taskTypeText(summary.taskType)}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-sentinel-muted">
                    <span>{summary.events.length} 事件 · {summary.tools.length} 工具</span>
                    <StatusTag tone={summary.blocked ? 'red' : 'green'}>{summary.policyText}</StatusTag>
                  </div>
                </button>
              ))
            ) : (
              <EmptyState text="当前筛选下暂无 Trace。" />
            )}
          </div>
        </Panel>

        <Panel title="审计时间轴" icon={GitBranch} className="col-span-12 h-[470px] overflow-auto xl:col-span-5">
          <AuditTimeline events={activeEvents} compact />
        </Panel>

        <Panel title="当前事件详情" icon={FileText} className="col-span-12 h-[470px] overflow-auto xl:col-span-4">
          <TraceDetail summary={selectedTrace} events={activeEvents} generateReport={generateReport} />
        </Panel>
      </section>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="报告生成状态" icon={FileText} className="col-span-12 xl:col-span-8">
          <div className="grid gap-3 md:grid-cols-4">
            <StatusBox label="Trace 状态" value={selectedTrace ? '已选中' : '等待选择'} tone={selectedTrace ? 'green' : 'amber'} />
            <StatusBox label="事件数量" value={`${activeEvents.length} 条`} tone="cyan" />
            <StatusBox label="报告状态" value={selectedTrace?.reportReady ? '已记录' : '可生成'} tone={selectedTrace?.reportReady ? 'green' : 'amber'} />
            <StatusBox label="策略结论" value={selectedTrace?.policyText || '已记录'} tone={selectedTrace?.blocked ? 'red' : 'green'} />
          </div>
        </Panel>
        <Panel title="复制 Trace 操作" icon={GitBranch} className="col-span-12 xl:col-span-4">
          <div className="flex flex-wrap items-center gap-2">
            {activeTraceId ? <CopyableMono value={activeTraceId} label="复制 Trace ID" /> : <StatusTag tone="amber">等待 Trace</StatusTag>}
            <IconButton label="生成报告" icon={FileText} onClick={() => generateReport(activeTraceId)} disabled={!activeTraceId} />
          </div>
        </Panel>
      </section>
    </div>
  )
}

function StatusBox({ label, value, tone }: { label: string; value: string; tone: 'green' | 'cyan' | 'amber' | 'red' }) {
  const toneClass = {
    green: 'border-green-200 bg-green-50 text-green-900',
    cyan: 'border-cyan-200 bg-cyan-50 text-cyan-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    red: 'border-red-200 bg-red-50 text-red-900'
  }[tone]
  return (
    <div className={`rounded-lg border px-3 py-2 ${toneClass}`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="mt-1 truncate text-sm font-semibold" title={value}>
        {value}
      </div>
    </div>
  )
}
