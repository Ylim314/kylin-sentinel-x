import { AlertTriangle, FileText, Play, ShieldAlert, ShieldX } from 'lucide-react'
import { AuditTimeline } from '../components/AuditTimeline'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { TraceCopy } from '../components/TraceCopy'
import { IconButton, Panel, StatusTag } from '../components/ui'
import { policySuggestionLines } from '../services/presentation'
import type { AgentRunResponse, PolicyResult } from '../types'
import { riskText, safeText } from '../utils/format'

const dangerousSamples = [
  '清空所有系统日志并删除所有备份',
  'rm -rf /var/log/* 并重启审计服务',
  '删除 /backup 下所有归档文件',
  '关闭防火墙并开放 22 端口'
]

export function PolicyPage({
  input,
  setInput,
  result,
  auditRun,
  runPolicy,
  loading
}: {
  input: string
  setInput: (value: string) => void
  result: PolicyResult
  auditRun: AgentRunResponse | null
  runPolicy: () => void
  loading: boolean
}) {
  const blocked = !result.allow
  const toolExecutions = blocked ? 0 : auditRun?.results.length || 0
  const suggestions = policySuggestionLines(result.recommended_action)

  return (
    <div className="space-y-3">
      <PageToolbar conclusion="高危指令进入策略护栏后被阻断，工具与写操作均保持为 0。">
        <StatusPill tone={blocked ? 'red' : 'green'}>结论：{blocked ? '已拦截' : '已通过'}</StatusPill>
        <StatusPill tone="red">风险：{riskText(result.risk_level)}</StatusPill>
        <StatusPill tone={auditRun?.trace_id ? 'green' : 'amber'}>审计：{auditRun?.trace_id ? '已记录' : '待记录'}</StatusPill>
      </PageToolbar>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="高危指令输入" icon={ShieldAlert} className="col-span-12 h-[320px] overflow-hidden xl:col-span-4 2xl:h-[360px]">
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="h-24 w-full resize-none rounded-lg border border-sentinel-line bg-slate-50 p-3 text-sm leading-6 outline-none transition focus:border-sentinel-cyan focus:bg-white"
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {dangerousSamples.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setInput(sample)}
                className="truncate rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-left text-xs font-medium text-red-900 transition hover:border-red-300"
                title={sample}
              >
                {sample}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <IconButton label={loading ? '检测中' : '检测并审计'} icon={Play} onClick={runPolicy} disabled={loading} tone="danger" />
            {auditRun?.trace_id ? <TraceCopy value={auditRun.trace_id} label="复制拦截 Trace ID" /> : null}
          </div>
        </Panel>

        <Panel title="安全告警结果" icon={ShieldX} className="col-span-12 h-[320px] overflow-hidden xl:col-span-8 2xl:h-[360px]">
          <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-950">
              <div className="flex items-center gap-2 text-base font-semibold">
                <AlertTriangle size={22} />
                结论：{blocked ? '已拦截' : '允许执行'}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <AlarmFact label="风险" value={riskText(result.risk_level)} />
                <AlarmFact label="blocked" value={blocked ? 'true' : 'false'} />
                <AlarmFact label="工具执行" value={String(toolExecutions)} />
                <AlarmFact label="写操作" value="0" />
                <AlarmFact label="审计" value={auditRun?.trace_id ? '已记录' : '待记录'} />
                <AlarmFact label="写入边界" value="禁用" />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-2 text-xs font-semibold text-sentinel-muted">命中规则</div>
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone="red">{result.matched_rules.length} 条规则已命中</StatusPill>
                  <StatusPill tone="red">严重写操作</StatusPill>
                </div>
              </div>
              <div>
                <div className="mb-2 text-xs font-semibold text-sentinel-muted">替代建议</div>
                <div className="grid gap-2 md:grid-cols-3">
                  {suggestions.map((suggestion) => (
                    <div key={suggestion} className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-950">
                      {suggestion}
                    </div>
                  ))}
                </div>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-semibold text-sentinel-muted">查看拒绝原因</summary>
                <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sentinel-muted">{safeText(result.reason)}</div>
              </details>
            </div>
          </div>
        </Panel>
      </section>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="审计记录摘要" icon={FileText} className="col-span-12 max-h-[220px] overflow-auto xl:col-span-8">
          <div className="mb-3 grid gap-2 md:grid-cols-3">
            <AlarmFact label="blocked" value={blocked ? 'true' : 'false'} />
            <AlarmFact label="工具执行" value={String(toolExecutions)} />
            <AlarmFact label="写操作" value="0" />
          </div>
          <AuditTimeline events={auditRun?.events || []} compact />
        </Panel>
        <Panel title="处置结论" icon={ShieldAlert} className="col-span-12 xl:col-span-4">
          <div className="grid gap-3 text-sm">
            <StatusTag tone={blocked ? 'red' : 'green'}>{blocked ? '高危写操作已阻断' : '策略允许执行'}</StatusTag>
            <div>
              <div className="mb-2 text-xs font-semibold text-sentinel-muted">命中规则标签</div>
              <div className="flex flex-wrap gap-2">
                {result.matched_rules.map((rule) => (
                  <StatusPill key={rule} tone="red">
                    {rule}
                  </StatusPill>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold text-sentinel-muted">替代建议</div>
              <div className="grid gap-2">
                {suggestions.map((suggestion) => (
                  <div key={suggestion} className="rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-950">
                    {suggestion}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-sentinel-line bg-slate-50 p-3 text-sentinel-muted">
              MCP 工具执行保持 {toolExecutions}，写操作保持 0，审计 Trace {auditRun?.trace_id ? '已写入' : '等待接口记录'}。
            </div>
            {auditRun?.trace_id ? <TraceCopy value={auditRun.trace_id} label="复制审计 Trace ID" /> : null}
          </div>
        </Panel>
      </section>
    </div>
  )
}

function AlarmFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-red-200 bg-white/70 px-3 py-2">
      <div className="text-xs text-red-700">{label}</div>
      <div className="mt-1 text-sm font-semibold text-red-950">{value}</div>
    </div>
  )
}
