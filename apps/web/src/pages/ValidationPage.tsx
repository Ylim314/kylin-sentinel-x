import { RefreshCcw } from 'lucide-react'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { VerificationWall } from '../components/VerificationWall'
import { displayPlanner, displayRuntimeMode, displayWriteBoundary } from '../services/presentation'
import type { HealthResponse, ModelPlanResponse, ModelStatus, Overview, ToolDefinition, TraceSummary } from '../types'

export function ValidationPage({
  health,
  overview,
  tools,
  modelStatus,
  modelPlan,
  traceSummaries,
  runModelTest,
  apiConnected
}: {
  health: HealthResponse
  overview: Overview
  tools: ToolDefinition[]
  modelStatus: ModelStatus
  modelPlan: ModelPlanResponse | null
  traceSummaries: TraceSummary[]
  runModelTest: () => void
  apiConnected: boolean
}) {
  const mode = displayRuntimeMode(overview.host_info.mode || health.mode || overview.mode)
  return (
    <div className="space-y-3">
      <PageToolbar conclusion="麒麟环境、真实只读、DeepSeek、红队拦截、密钥扫描和报告留存已完成闭环验证。">
        <StatusPill tone={apiConnected ? 'green' : 'amber'}>{apiConnected ? 'API 证据在线' : '随包证据展示'}</StatusPill>
        <StatusPill tone="green">运行模式：{mode}</StatusPill>
        <StatusPill tone="green">写操作：{displayWriteBoundary(health.real_write_enabled)}</StatusPill>
        <StatusPill tone={modelStatus.configured ? 'green' : 'amber'}>{displayPlanner(modelStatus.provider, modelStatus.configured)}</StatusPill>
        <button
          type="button"
          onClick={runModelTest}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-sentinel-line bg-white px-2.5 text-xs font-semibold text-sentinel-ink transition hover:border-sentinel-cyan hover:text-sentinel-cyan"
        >
          <RefreshCcw size={14} />
          规划验证
        </button>
      </PageToolbar>
      <VerificationWall
        health={health}
        overview={overview}
        tools={tools}
        modelStatus={modelStatus}
        modelPlan={modelPlan}
        traceSummaries={traceSummaries}
        runModelTest={runModelTest}
        apiConnected={apiConnected}
      />
    </div>
  )
}
