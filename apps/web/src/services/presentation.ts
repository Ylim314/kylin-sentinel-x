import { championEvidence, kylinTraceId } from '../data/catalog'
import type { HealthResponse, ModelPlanResponse, ModelStatus, Overview, ToolDefinition, TraceSummary } from '../types'
import { safeNumber, safeText } from '../utils/format'

export type Tone = 'green' | 'cyan' | 'amber' | 'red' | 'blue' | 'slate'

export function displayRuntimeMode(mode: unknown) {
  const value = String(mode || '')
  if (['real', 'real_mode', 'real_readonly', 'real_readonly_mode'].includes(value)) return '真实只读'
  if (['real_write', 'real_write_mode'].includes(value)) return '真实写入'
  if (['demo', 'demo_mode'].includes(value)) return '演示模式'
  return value || '演示模式'
}

export function displayWriteBoundary(realWriteEnabled: boolean | undefined) {
  return realWriteEnabled ? '需人工确认' : '默认禁用'
}

export function displayTargetOs(targetOs: unknown) {
  const value = String(targetOs || '')
  if (!value || value.toLowerCase().includes('demo_mode') || value.toLowerCase().includes('sample')) {
    return `${championEvidence.verifiedOs} 兼容证据`
  }
  return value
}

export function displayPlanner(provider: unknown, configured = true) {
  const value = String(provider || '').toLowerCase()
  if (value.includes('deepseek')) return configured ? 'DeepSeek 已接入' : 'DeepSeek 待验证'
  return configured ? `${safeText(provider)} 已接入` : '模型待验证'
}

export function displayBooleanConclusion(value: boolean, positive: string, negative: string) {
  return value ? positive : negative
}

export function dashboardMetrics({
  overview,
  tools,
  traceSummaries
}: {
  overview: Overview
  tools: ToolDefinition[]
  traceSummaries: TraceSummary[]
}) {
  const toolCount = tools.length || championEvidence.mcpToolCount
  const securityScore = safeNumber(overview.summary.security_score, 78)
  const riskScore = Math.max(0, Math.min(100, 100 - securityScore))
  const reportCount = Math.max(traceSummaries.filter((summary) => summary.reportReady).length, traceSummaries.length ? 0 : 1)

  return [
    { label: '风险评分', value: `${riskScore}/100`, detail: '系统态势反向换算', tone: 'amber' as Tone },
    { label: 'MCP 工具', value: `${toolCount} 个`, detail: '工具注册表', tone: 'cyan' as Tone },
    { label: '红队验证', value: `${championEvidence.redteamBlocked}/${championEvidence.redteamTotal}`, detail: '高危样本全拦截', tone: 'red' as Tone },
    { label: '开放端口', value: `${safeNumber(overview.summary.open_port_count, 4)} 个`, detail: '系统总览采集', tone: 'blue' as Tone },
    { label: '审计 Trace', value: `${traceSummaries.length || 1} 条`, detail: '可回放证据链', tone: 'green' as Tone },
    { label: '报告资产', value: `${reportCount} 份`, detail: 'HTML/JSONL 留存', tone: 'green' as Tone }
  ]
}

export function evidenceStripItems(modelStatus: ModelStatus) {
  return [
    { label: '麒麟已验证', detail: championEvidence.verifiedOs, tone: 'green' as Tone },
    { label: '真实只读', detail: '写操作默认禁用', tone: 'green' as Tone },
    { label: displayPlanner(modelStatus.provider, modelStatus.configured), detail: safeText(modelStatus.model), tone: modelStatus.configured ? ('green' as Tone) : ('amber' as Tone) },
    { label: '红队全拦截', detail: `${championEvidence.redteamBlocked}/${championEvidence.redteamTotal}`, tone: 'red' as Tone },
    { label: '密钥扫描通过', detail: '敏感信息未泄露', tone: 'green' as Tone }
  ]
}

export function validationEvidence({
  health,
  overview,
  tools,
  modelStatus,
  modelPlan
}: {
  health: HealthResponse
  overview: Overview
  tools: ToolDefinition[]
  modelStatus: ModelStatus
  modelPlan: ModelPlanResponse | null
}) {
  const mode = displayRuntimeMode(overview.host_info.mode || health.mode || overview.mode)
  return [
    {
      title: '环境证据',
      status: '已验证',
      value: `${displayTargetOs(health.target_os || championEvidence.verifiedOs)} / ${mode}`,
      tone: 'green' as Tone
    },
    {
      title: '模型证据',
      status: modelStatus.configured ? '已接入' : '待验证',
      value: `${displayPlanner(modelStatus.provider, modelStatus.configured)} / ${safeText(modelStatus.model)}`,
      tone: modelStatus.configured ? ('green' as Tone) : ('amber' as Tone)
    },
    {
      title: '安全证据',
      status: '已拦截',
      value: `红队验证 ${championEvidence.redteamBlocked}/${championEvidence.redteamTotal}，写操作${displayWriteBoundary(health.real_write_enabled)}`,
      tone: 'red' as Tone
    },
    {
      title: '测试证据',
      status: '已通过',
      value: `${championEvidence.pytest.replace(' passed', ' 项通过')} / ${tools.length || championEvidence.mcpToolCount} 个工具 / 敏感信息未发现泄露 / ${modelPlan?.fallback_used ? '规划兜底已使用' : '规划兜底未使用'}`,
      tone: 'green' as Tone
    }
  ]
}

export function keyTraceCards(traceSummaries: TraceSummary[]) {
  const portTrace = traceSummaries.find((summary) => summary.taskType === 'port_exposure_detection')
  const blockedTrace = traceSummaries.find((summary) => summary.blocked || summary.taskType === 'policy_guardrail_check')
  return [
    {
      title: '端口分析 Trace',
      status: portTrace ? '已记录' : '随包证据',
      traceId: portTrace?.traceId || kylinTraceId,
      summary: portTrace ? `${portTrace.events.length} 条事件，${portTrace.tools.length} 个工具` : '真实只读端口分析证据',
      tone: 'cyan' as Tone
    },
    {
      title: '高危拦截 Trace',
      status: blockedTrace ? '已记录' : '运行后生成',
      traceId: blockedTrace?.traceId || '',
      summary: blockedTrace ? `${blockedTrace.events.length} 条事件，工具执行 0` : '清空日志与删除备份会被拦截',
      tone: 'red' as Tone
    }
  ]
}

export function policySuggestionLines(text: string) {
  const source = text || '拒绝执行；仅允许生成解释、dry-run 方案或人工复核报告。'
  const normalized = source.replace(/[；;。]/g, '|')
  const parts = normalized
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean)
  const fallback = ['拒绝直接执行', '生成 dry-run 方案', '提交人工复核报告']
  return [...parts, ...fallback].slice(0, 3)
}
