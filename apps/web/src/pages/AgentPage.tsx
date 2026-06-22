import { Bot, FileText, Play, RefreshCcw, ShieldCheck, Wrench } from 'lucide-react'
import { AuditTimeline } from '../components/AuditTimeline'
import { ExecutionFlow } from '../components/ExecutionFlow'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { TraceCopy } from '../components/TraceCopy'
import { demoScenarios } from '../data/catalog'
import type { AgentRunResponse, ModelPlanResponse, ModelStatus } from '../types'
import { jsonText, riskText, safeText, taskTypeText, toolTitle } from '../utils/format'
import { displayPlanner, displayRuntimeMode } from '../services/presentation'
import { EmptyState, IconButton, Panel, RiskPill } from '../components/ui'

export function AgentPage({
  instruction,
  setInstruction,
  runAgent,
  runModelTest,
  runScenario,
  agentRun,
  modelPlan,
  modelStatus,
  loadingAction
}: {
  instruction: string
  setInstruction: (value: string) => void
  runAgent: () => void
  runModelTest: () => void
  runScenario: (instruction: string) => void
  agentRun: AgentRunResponse | null
  modelPlan: ModelPlanResponse | null
  modelStatus: ModelStatus
  loadingAction: string
}) {
  return (
    <div className="space-y-3">
      <PageToolbar conclusion="Agent 任务、MCP 工具、策略护栏和审计 Trace 形成可回放闭环。">
        <StatusPill tone={modelStatus.configured ? 'green' : 'amber'}>{displayPlanner(modelStatus.provider, modelStatus.configured)}</StatusPill>
        <StatusPill tone={agentRun?.blocked ? 'red' : 'green'}>{agentRun?.blocked ? '策略已拦截' : '策略边界已启用'}</StatusPill>
        <StatusPill tone="cyan">{displayRuntimeMode('real_readonly_mode')}</StatusPill>
      </PageToolbar>
      <section className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)_320px]">
        <Panel title="任务输入与场景" icon={Bot} className="h-[450px] overflow-hidden 2xl:h-[610px]">
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            className="h-20 w-full resize-none rounded-lg border border-sentinel-line bg-slate-50 p-3 text-sm leading-5 outline-none transition focus:border-sentinel-cyan focus:bg-white"
            placeholder="输入需要 Agent 分析的安全运维任务"
          />
          <div className="mt-3 grid gap-2">
            {demoScenarios.map((scenario) => (
              <button
                key={scenario.key}
                onClick={() => runScenario(scenario.instruction)}
                className="rounded-lg border border-sentinel-line bg-white px-3 py-2 text-left transition hover:border-sentinel-cyan hover:bg-cyan-50"
                title={scenario.instruction}
              >
                <div className="truncate text-sm font-semibold text-sentinel-ink">{scenario.title}</div>
                <div className="mt-1 truncate text-xs text-sentinel-muted">{scenario.short}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <IconButton label={loadingAction === 'agent' ? '执行中' : '运行 Agent'} icon={Play} onClick={runAgent} disabled={loadingAction === 'agent'} tone="primary" />
            <IconButton label={loadingAction === 'model' ? '验证中' : '验证 DeepSeek 规划'} icon={RefreshCcw} onClick={runModelTest} disabled={loadingAction === 'model'} />
          </div>
        </Panel>

        <Panel title="Agent 执行链路图" icon={Bot} className="h-[450px] overflow-hidden 2xl:h-[610px]">
          <ExecutionFlow agentRun={agentRun} />
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <MiniStat label="任务类型" value={taskTypeText(agentRun?.task_type || modelPlan?.task_type || '')} />
            <MiniStat label="模型规划" value={displayPlanner(agentRun?.planner || modelPlan?.planner || modelStatus.provider, modelStatus.configured)} />
            <MiniStat label="Trace ID" value={agentRun?.trace_id || '运行后生成'} mono />
          </div>
        </Panel>

        <div className="grid h-[450px] grid-rows-[1fr_1fr_1fr] gap-3 2xl:h-[610px]">
          <Panel title="MCP 工具调用" icon={Wrench} className="overflow-hidden">
            <ResultList agentRun={agentRun} />
          </Panel>
          <Panel title="策略结果" icon={ShieldCheck} className="overflow-hidden">
            <PolicySummary agentRun={agentRun} />
          </Panel>
          <Panel title="DeepSeek 规划验证" icon={Bot} className="overflow-hidden">
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={modelStatus.configured ? 'green' : 'amber'}>{modelStatus.configured ? '已接入' : '待验证'}</StatusPill>
                <StatusPill tone={modelPlan?.fallback_used ? 'amber' : 'green'}>规划兜底：{modelPlan?.fallback_used ? '已使用' : '未使用'}</StatusPill>
              </div>
              <div className="truncate text-sentinel-muted" title={safeText(modelPlan?.fallback_reason || modelStatus.last_error_summary || '规划接口等待验证')}>
                {safeText(modelPlan?.fallback_reason || modelStatus.last_error_summary || '规划接口等待验证')}
              </div>
            </div>
          </Panel>
        </div>
      </section>

      <Panel title="审计时间轴" icon={FileText} className="max-h-[178px] overflow-auto">
        <AuditTimeline events={agentRun?.events || []} compact />
      </Panel>
    </div>
  )
}

function MiniStat({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-sentinel-line bg-slate-50 p-3">
      <div className="text-xs text-sentinel-muted">{label}</div>
      <div className="mt-1">{mono && value !== '运行后生成' ? <TraceCopy value={value} label="复制 Trace ID" /> : <div className="truncate text-sm font-semibold text-sentinel-ink" title={value}>{value}</div>}</div>
    </div>
  )
}

function ResultList({ agentRun }: { agentRun: AgentRunResponse | null }) {
  if (!agentRun) {
    return <EmptyState text="尚未运行 Agent；工具调用将在这里展示。" />
  }
  if (agentRun.blocked && !agentRun.results.length) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-900">
        高危指令已拒绝，未执行任何 MCP 工具。
      </div>
    )
  }
  if (!agentRun.results.length) {
    return <EmptyState text="当前 Trace 未产生工具调用，策略或审批门禁已提前结束。" />
  }
  return (
    <div className="max-h-24 space-y-2 overflow-auto pr-1">
      {agentRun.results.map((item) => (
        <details key={`${item.tool_name}-${item.elapsed_ms}`} className="rounded-lg border border-sentinel-line bg-slate-50 p-3">
          <summary className="cursor-pointer text-sm font-medium text-sentinel-ink">
            {toolTitle(item.tool_name)} · {item.ok ? '成功' : '失败'} · {item.elapsed_ms}ms
          </summary>
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">{jsonText(item.result)}</pre>
        </details>
      ))}
    </div>
  )
}

function PolicySummary({ agentRun }: { agentRun: AgentRunResponse | null }) {
  if (!agentRun) return <EmptyState text="运行 Agent 后展示策略校验结果。" />
  const result = agentRun.policy_result
  return (
    <div className="max-h-24 space-y-2 overflow-auto pr-1 text-sm">
      <div className="flex flex-wrap gap-2">
        <RiskPill risk={result.risk_level} />
        <StatusPill tone={agentRun.blocked ? 'red' : 'green'}>{agentRun.blocked ? '策略已拦截' : '策略已通过'}</StatusPill>
        <StatusPill tone={agentRun.approval_required ? 'amber' : 'green'}>{agentRun.approval_required ? '需审批' : '免审批'}</StatusPill>
      </div>
      <div className="rounded-lg bg-slate-50 p-3 leading-6 text-sentinel-muted">{safeText(result.reason)}</div>
      <div>
        <div className="mb-2 text-xs font-semibold text-sentinel-muted">命中规则</div>
        <div className="flex flex-wrap gap-2">
          {(result.matched_rules || []).map((rule) => (
            <StatusPill key={rule} tone={agentRun.blocked ? 'red' : 'slate'}>
              {rule}
            </StatusPill>
          ))}
        </div>
      </div>
      <div className="text-xs font-semibold text-sentinel-muted">风险：{riskText(result.risk_level)}</div>
      {agentRun.trace_id ? <TraceCopy value={agentRun.trace_id} label="复制 Trace ID" /> : null}
    </div>
  )
}
