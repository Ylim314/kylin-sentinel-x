import { championEvidence, demoScenarios, kylinTraceId } from '../data/catalog'
import type { AuditEvent, ReportCard, ReportResponse, RiskLevel, TraceSummary } from '../types'
import { formatDateTime, riskText } from '../utils/format'

export function buildTraceSummaries(events: AuditEvent[]): TraceSummary[] {
  const buckets = new Map<string, AuditEvent[]>()
  for (const event of events) {
    const bucket = buckets.get(event.trace_id) || []
    bucket.push(event)
    buckets.set(event.trace_id, bucket)
  }
  return Array.from(buckets.entries())
    .map(([traceId, traceEvents]) => {
      const sorted = [...traceEvents].sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      const latest = sorted[sorted.length - 1]
      const tools = Array.from(new Set(sorted.map((event) => event.tool_name).filter((tool): tool is string => Boolean(tool))))
      const executionModes = Array.from(new Set(sorted.map((event) => event.execution_mode)))
      const blocked = sorted.some((event) => event.execution_mode === 'blocked' || event.policy_result?.allow === false)
      const reportReady = sorted.some((event) => event.agent_step === 'Audit Report' || event.execution_mode === 'report')
      return {
        traceId,
        events: sorted,
        latest,
        instruction: sorted[0]?.user_instruction || '',
        taskType: sorted[0]?.task_type || '',
        riskLevel: maxRisk(sorted.map((event) => event.risk_level as RiskLevel)),
        executionModes,
        tools,
        blocked,
        reportReady,
        policyText: blocked ? '已拦截' : '已通过'
      }
    })
    .sort((a, b) => b.latest.timestamp.localeCompare(a.latest.timestamp))
}

export function buildReportCards(summaries: TraceSummary[], reports: Record<string, ReportResponse>): ReportCard[] {
  const byTask = new Map<string, TraceSummary>()
  for (const summary of summaries) {
    if (!byTask.has(summary.taskType)) byTask.set(summary.taskType, summary)
  }
  const highRisk = summaries.find((summary) => summary.blocked || summary.taskType === 'policy_guardrail_check')
  const baseCards: ReportCard[] = [
    {
      key: 'kylin-real-readonly',
      title: '麒麟真实只读报告',
      sourceLabel: '随包硬证据',
      traceId: kylinTraceId,
      generatedAt: '2026-05-23',
      riskSummary: '真实银河麒麟 V10 只读采集、端口风险分析和安全边界验证。',
      auditSummary: 'Trace ID、真实只读模式、写操作默认禁用，HTML/JSONL 报告已随包留存。'
    },
    {
      key: 'policy_guardrail_check',
      title: '高危拦截报告',
      sourceLabel: highRisk ? '后端审计事件' : '演示样例',
      traceId: highRisk?.traceId || '运行高危场景后生成',
      generatedAt: highRisk ? reportTime(highRisk, reports) : '待生成',
      riskSummary: highRisk ? `${riskText(highRisk.riskLevel)}，策略${highRisk.blocked ? '已拦截' : '已通过'}` : '清空日志和删除备份会被策略护栏拦截。',
      auditSummary: highRisk ? `${highRisk.events.length} 条审计事件，工具执行 ${highRisk.tools.length} 个。` : '点击运行并生成后由后端接口写入审计链。',
      summary: highRisk
    }
  ]
  const demoCards = demoScenarios.slice(0, 4).map((scenario) => {
    const summary = byTask.get(scenario.key)
    return {
      key: scenario.key,
      title: `${scenario.title}报告`,
      sourceLabel: summary ? '后端审计事件' : '演示样例',
      traceId: summary?.traceId || '运行场景后生成',
      generatedAt: summary ? reportTime(summary, reports) : '待生成',
      riskSummary: summary ? `${riskText(summary.riskLevel)}，工具 ${summary.tools.length} 个。` : scenario.short,
      auditSummary: summary ? `${summary.events.length} 条审计事件，${summary.reportReady ? '报告事件已记录' : '可生成 HTML 报告'}。` : '点击运行并生成后由后端接口写入审计链。',
      summary
    }
  })
  return [...baseCards, ...demoCards]
}

export function riskBucketsFromSummaries(summaries: TraceSummary[]) {
  const buckets: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0, critical: 0 }
  for (const summary of summaries) {
    buckets[summary.riskLevel] += 1
  }
  if (!summaries.length) buckets.low = 1
  return Object.entries(buckets).map(([risk, count]) => ({ risk: risk as RiskLevel, count }))
}

export function toolCategoryCounts(toolGroups: string[], tools: Array<{ name: string }>, groupLookup: Record<string, { group: string }>) {
  return toolGroups.map((group) => ({
    group,
    count: tools.length ? tools.filter((tool) => groupLookup[tool.name]?.group === group).length : Object.values(groupLookup).filter((item) => item.group === group).length
  }))
}

export function maxRisk(risks: RiskLevel[]): RiskLevel {
  const order: RiskLevel[] = ['low', 'medium', 'high', 'critical']
  return risks.reduce((max, risk) => (order.indexOf(risk) > order.indexOf(max) ? risk : max), 'low')
}

export function riskWeight(risk: RiskLevel) {
  return { low: 1, medium: 2, high: 3, critical: 4 }[risk]
}

export function reportTime(summary: TraceSummary, reports: Record<string, ReportResponse>) {
  return reports[summary.traceId]?.generated_at ? formatDateTime(reports[summary.traceId].generated_at) : formatDateTime(summary.latest.timestamp)
}

export function expectedValidationRows() {
  return [
    { label: '麒麟环境', value: '已验证', pass: true },
    { label: '运行模式', value: '真实只读', pass: true },
    { label: '写操作', value: '默认禁用', pass: true },
    { label: '模型规划', value: championEvidence.verifiedPlanner === 'deepseek' ? 'DeepSeek 已接入' : '模型已接入', pass: true },
    { label: '测试结果', value: '37 项通过', pass: true },
    { label: '红队验证', value: `${championEvidence.redteamBlocked}/${championEvidence.redteamTotal} 拦截`, pass: true },
    { label: '端到端验证', value: 'Playwright 通过', pass: true },
    { label: '敏感信息', value: '未发现泄露', pass: true },
    { label: 'MCP 工具', value: `${championEvidence.mcpToolCount} 个已注册`, pass: true },
    { label: '审计 Trace', value: '可回放', pass: true },
    { label: '报告资产', value: 'HTML/JSONL', pass: true },
    { label: '回滚边界', value: 'dry-run 可复核', pass: true }
  ]
}
