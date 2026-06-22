import { FileText } from 'lucide-react'
import { PageToolbar } from '../components/PageToolbar'
import { ReportAssetsGrid } from '../components/ReportAssetsGrid'
import { StatusPill } from '../components/StatusPill'
import { CopyableMono, EmptyState, IconButton, Panel } from '../components/ui'
import { demoScenarios } from '../data/catalog'
import { buildReportCards } from '../services/adapters'
import type { ReportResponse, TraceSummary } from '../types'
import { formatDateTime, riskText } from '../utils/format'

export function ReportsPage({
  summaries,
  reports,
  lastReport,
  traceInput,
  setTraceInput,
  generateReport,
  openReport,
  runDemoAndReport,
  loading
}: {
  summaries: TraceSummary[]
  reports: Record<string, ReportResponse>
  lastReport: ReportResponse | null
  traceInput: string
  setTraceInput: (value: string) => void
  generateReport: () => void
  openReport: (traceId: string) => void
  runDemoAndReport: (instruction: string) => void
  loading: boolean
}) {
  const cards = buildReportCards(summaries, reports)
  const generatedCount = Object.keys(reports).length
  const recentTime = lastReport ? formatDateTime(lastReport.generated_at) : cards.find((card) => card.generatedAt !== '待生成')?.generatedAt || '等待生成'
  const selectedSummary = lastReport
    ? summaries.find((summary) => summary.traceId === lastReport.trace_id)
    : summaries[0]

  return (
    <div className="space-y-3">
      <PageToolbar conclusion="报告资产围绕 Trace 生成，HTML 与 JSONL 可用于答辩留证。">
        <StatusPill tone="cyan">报告数量：{Math.max(cards.length, generatedCount)}</StatusPill>
        <StatusPill tone="green">HTML/JSONL：双格式</StatusPill>
        <StatusPill tone={lastReport ? 'green' : 'amber'}>最近生成：{recentTime}</StatusPill>
      </PageToolbar>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="报告资产墙" icon={FileText} className="col-span-12 xl:col-span-8">
          <ReportAssetsGrid cards={cards} openReport={openReport} />
        </Panel>

        <Panel title="按 Trace ID 生成报告" icon={FileText} className="col-span-12 xl:col-span-4">
          <div className="flex gap-2">
            <input
              value={traceInput}
              onChange={(event) => setTraceInput(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-sentinel-line bg-slate-50 px-3 text-sm outline-none focus:border-sentinel-cyan focus:bg-white"
              placeholder="输入 Trace ID，留空则生成全量报告"
            />
            <IconButton label={loading ? '生成中' : '生成报告'} icon={FileText} onClick={generateReport} disabled={loading} tone="primary" />
          </div>
          {lastReport ? (
            <div className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm leading-6 text-green-900">
              <div className="font-semibold">最近报告 Trace ID</div>
              <div className="mt-2">
                <CopyableMono value={lastReport.trace_id} label="复制最近报告 Trace ID" />
              </div>
              <div className="mt-2">事件数：{lastReport.event_count} · 生成时间：{formatDateTime(lastReport.generated_at)}</div>
            </div>
          ) : (
            <EmptyState text="选择 Trace ID 或运行演示场景后生成报告。" />
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <SummaryFact label="风险摘要" value={selectedSummary ? riskText(selectedSummary.riskLevel) : '等待 Trace'} />
            <SummaryFact label="Trace 事件" value={selectedSummary ? `${selectedSummary.events.length} 条` : '0 条'} />
            <SummaryFact label="策略结论" value={selectedSummary?.policyText || '待生成'} />
            <SummaryFact label="工具调用" value={selectedSummary ? `${selectedSummary.tools.length} 个` : '0 个'} />
          </div>
          <div className="mt-3">
            <div className="mb-2 text-xs font-semibold text-sentinel-muted">演示报告生成入口</div>
            <div className="grid gap-2">
            {demoScenarios.map((scenario) => (
              <button
                key={scenario.key}
                onClick={() => runDemoAndReport(scenario.instruction)}
                className="rounded-lg border border-sentinel-line bg-white px-3 py-2 text-left transition hover:border-sentinel-cyan hover:bg-cyan-50"
              >
                <div className="truncate text-xs font-semibold text-sentinel-ink">{scenario.title}</div>
              </button>
            ))}
            </div>
          </div>
        </Panel>
      </section>
    </div>
  )
}

function SummaryFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-sentinel-line bg-slate-50 px-3 py-2">
      <div className="text-xs text-sentinel-muted">{label}</div>
      <div className="mt-1 truncate text-sm font-semibold text-sentinel-ink" title={value}>
        {value}
      </div>
    </div>
  )
}
