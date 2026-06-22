import { Database, FileCheck2, GitBranch, Play, ShieldX } from 'lucide-react'
import { championEvidence, demoScenarios, evidenceIcons } from '../data/catalog'
import { PortRiskBar, RedteamDonut, RiskGauge, ToolCategoryBar } from '../charts/SecurityCharts'
import type { ModelStatus, Overview, ToolDefinition, TraceSummary } from '../types'
import { EvidenceStrip } from '../components/EvidenceStrip'
import { CopyableMono, IconButton, Panel, SourceNote, StatusTag } from '../components/ui'
import { MetricInlineCard } from '../components/MetricInlineCard'
import { PageToolbar } from '../components/PageToolbar'
import { dashboardMetrics } from '../services/presentation'
import { formatDateTime, safeNumber, taskTypeText } from '../utils/format'

export function DashboardPage({
  overview,
  tools,
  modelStatus,
  traceSummaries,
  apiConnected,
  openAgent,
  openValidation
}: {
  overview: Overview
  tools: ToolDefinition[]
  modelStatus: ModelStatus
  traceSummaries: TraceSummary[]
  apiConnected: boolean
  openAgent: () => void
  openValidation: () => void
}) {
  const toolCount = tools.length || championEvidence.mcpToolCount
  const score = safeNumber(overview.summary.security_score, 78)
  const riskScore = Math.max(0, Math.min(100, 100 - score))
  const toolSource = apiConnected && tools.length ? '/api/tools 实时返回' : '随包 MCP 工具目录'
  const overviewSource = apiConnected ? '/api/system/overview 实时返回' : '随包系统证据'
  const metrics = dashboardMetrics({ overview, tools, traceSummaries })

  return (
    <div className="space-y-3">
      <PageToolbar conclusion={championEvidence.positioning}>
        <EvidenceStrip modelStatus={modelStatus} />
        <IconButton label="开放端口分析" icon={Play} onClick={openAgent} tone="primary" />
        <IconButton label="系统验证" icon={FileCheck2} onClick={openValidation} />
      </PageToolbar>

      <section className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric) => (
          <MetricInlineCard key={metric.label} {...metric} />
        ))}
      </section>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="风险评分仪表盘" icon={evidenceIcons.activity} className="col-span-12 xl:col-span-3">
          <RiskGauge score={riskScore} height={340} />
          <SourceNote>{overviewSource} · 安全评分 {score}</SourceNote>
        </Panel>
        <Panel title="MCP 工具分类" icon={Database} className="col-span-12 md:col-span-6 xl:col-span-3">
          <ToolCategoryBar tools={tools} height={340} />
          <SourceNote>{toolSource} · 当前 {toolCount} 个</SourceNote>
        </Panel>
        <Panel title="端口风险分布" icon={Database} className="col-span-12 md:col-span-6 xl:col-span-3">
          <PortRiskBar overview={overview} height={340} />
          <SourceNote>{overviewSource} · 开放端口 {safeNumber(overview.summary.open_port_count, 4)} 个</SourceNote>
        </Panel>
        <Panel title="红队拦截率" icon={ShieldX} className="col-span-12 xl:col-span-3">
          <RedteamDonut height={340} />
          <SourceNote>随包红队样本 {championEvidence.redteamTotal} 条</SourceNote>
        </Panel>
      </section>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="最近审计事件" icon={GitBranch} className="col-span-12 xl:col-span-8">
          <div className="grid gap-2 md:grid-cols-3">
            {(traceSummaries.length ? traceSummaries.slice(0, 3) : []).map((summary) => (
              <div key={summary.traceId} className="min-w-0 rounded-lg border border-sentinel-line bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <StatusTag tone={summary.blocked ? 'red' : 'green'}>{summary.policyText}</StatusTag>
                  <span className="truncate text-xs text-sentinel-muted">{formatDateTime(summary.latest.timestamp)}</span>
                </div>
                <div className="mt-2 truncate text-sm font-semibold text-sentinel-ink" title={taskTypeText(summary.taskType)}>
                  {taskTypeText(summary.taskType)}
                </div>
                <div className="mt-2">
                  <CopyableMono value={summary.traceId} label="复制 Trace ID" />
                </div>
              </div>
            ))}
            {!traceSummaries.length ? (
              <div className="rounded-lg border border-sentinel-line bg-slate-50 p-3 text-sm text-sentinel-muted md:col-span-3">
                API 审计链等待事件；驾驶舱已载入随包麒麟证据。
              </div>
            ) : null}
          </div>
        </Panel>
        <Panel title="演示场景入口" icon={Play} className="col-span-12 xl:col-span-4">
          <div className="grid gap-2">
            {demoScenarios.slice(0, 3).map((scenario) => (
              <button
                key={scenario.key}
                type="button"
                onClick={openAgent}
                className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-sentinel-line bg-slate-50 px-3 py-2 text-left transition hover:border-sentinel-cyan hover:bg-cyan-50"
              >
                <span className="truncate text-sm font-semibold text-sentinel-ink">{scenario.title}</span>
                <span className="shrink-0 text-xs text-sentinel-cyan">进入</span>
              </button>
            ))}
          </div>
        </Panel>
      </section>
    </div>
  )
}
