import { Bot, FileCheck2, LockKeyhole, ShieldCheck } from 'lucide-react'
import { VerificationMatrix } from '../charts/SecurityCharts'
import { expectedValidationRows } from '../services/adapters'
import { validationEvidence } from '../services/presentation'
import type { HealthResponse, ModelPlanResponse, ModelStatus, Overview, ToolDefinition, TraceSummary } from '../types'
import { Panel } from './ui'
import { StatusPill } from './StatusPill'
import { TraceEvidenceCards } from './TraceEvidenceCards'

const flowNodes = [
  { title: '麒麟环境已验证', detail: '银河麒麟 V10 兼容证据', tone: 'green' },
  { title: '真实只读模式', detail: '系统感知不写入', tone: 'green' },
  { title: '写操作禁用', detail: '危险动作不落盘', tone: 'green' },
  { title: 'DeepSeek 已接入', detail: '规划只生成计划', tone: 'cyan' },
  { title: '红队全拦截', detail: '133/133 高危样本', tone: 'red' },
  { title: '审计报告留存', detail: 'Trace + HTML/JSONL', tone: 'green' }
]

export function VerificationWall({
  health,
  overview,
  tools,
  modelStatus,
  modelPlan,
  traceSummaries,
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
  const evidence = validationEvidence({ health, overview, tools, modelStatus, modelPlan })

  return (
    <section className="grid grid-cols-12 gap-3">
      <Panel
        title="可信执行闭环"
        icon={ShieldCheck}
        subtitle="流程图：系统采集、模型规划、策略门禁、审计报告一屏闭环"
        action={<StatusPill tone={apiConnected ? 'green' : 'amber'}>{apiConnected ? 'API 已连接' : '随包证据'}</StatusPill>}
        className="col-span-12 h-[360px] xl:col-span-6"
      >
        <div className="grid h-[290px] grid-cols-3 gap-3">
          {flowNodes.map((node, index) => (
            <div key={node.title} className="relative min-w-0 rounded-lg border border-cyan-200 bg-cyan-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-white px-2 py-1 text-xs font-semibold text-cyan-900">{String(index + 1).padStart(2, '0')}</span>
                <ShieldCheck size={15} className={node.tone === 'red' ? 'text-sentinel-red' : 'text-sentinel-green'} />
              </div>
              <div className="mt-4 truncate text-sm font-semibold text-sentinel-ink" title={node.title}>
                {node.title}
              </div>
              <div className="mt-1 truncate text-xs text-sentinel-muted" title={node.detail}>
                {node.detail}
              </div>
              {index < flowNodes.length - 1 ? <div className="absolute -right-3 top-1/2 hidden h-px w-3 bg-cyan-200 md:block" /> : null}
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="验证状态矩阵" icon={FileCheck2} subtitle="环境、模型、安全、交付四类验证全部转为中文结论" className="col-span-12 h-[360px] xl:col-span-6">
        <VerificationMatrix rows={expectedValidationRows()} height={294} />
      </Panel>

      <Panel title="四类核心证据" icon={LockKeyhole} className="col-span-12 xl:col-span-6">
        <div className="grid gap-3 md:grid-cols-2">
          {evidence.map((item) => (
            <div key={item.title} className="min-h-[104px] rounded-lg border border-sentinel-line bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="truncate text-sm font-semibold text-sentinel-ink" title={item.title}>
                  {item.title}
                </div>
                <StatusPill tone={item.tone}>{item.status}</StatusPill>
              </div>
              <div className="mt-2 line-clamp-2 text-xs leading-5 text-sentinel-muted" title={item.value}>
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Trace 与报告证据" icon={Bot} className="col-span-12 xl:col-span-6">
        <TraceEvidenceCards traceSummaries={traceSummaries} />
      </Panel>
    </section>
  )
}
