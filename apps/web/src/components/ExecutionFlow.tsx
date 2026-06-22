import { canonicalGraphLabels, graphLabelMap } from '../data/catalog'
import type { AgentRunResponse, RiskLevel } from '../types'
import { statusText, toolTitle } from '../utils/format'

export function ExecutionFlow({ agentRun }: { agentRun: AgentRunResponse | null }) {
  const nodes = buildNodes(agentRun)
  return (
    <div className="grid min-h-[246px] gap-3 rounded-lg border border-sentinel-line bg-slate-50 p-3 lg:grid-cols-5">
      {nodes.map((node, index) => (
        <div key={node.label} className="relative min-w-0">
          <div className={`flex h-full min-h-[88px] flex-col justify-between rounded-lg border p-3 shadow-sm ${node.classes}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md bg-white/70 px-2 py-1 text-xs font-semibold text-sentinel-muted">{String(index + 1).padStart(2, '0')}</span>
              <span className="text-xs font-semibold">{node.status}</span>
            </div>
            <div className="mt-3 min-w-0">
              <div className="truncate text-sm font-semibold text-sentinel-ink" title={node.label}>
                {node.label}
              </div>
              <div className="mt-1 truncate text-xs text-sentinel-muted" title={node.detail}>
                {node.detail}
              </div>
            </div>
          </div>
          {index < nodes.length - 1 ? <div className="pointer-events-none absolute left-full top-1/2 hidden h-px w-3 bg-sentinel-line lg:block" /> : null}
        </div>
      ))}
    </div>
  )
}

function buildNodes(agentRun: AgentRunResponse | null) {
  const byLabel = new Map((agentRun?.graph || []).map((node) => [node.label, node]))
  return canonicalGraphLabels.map((label) => {
    const source = byLabel.get(label)
    const status = source?.status || 'pending'
    return {
      label: graphLabelMap[label],
      status: statusText(status),
      detail: source?.tool_name ? toolTitle(source.tool_name) : status === 'pending' ? '等待执行' : '已进入审计链',
      classes: nodeClasses(status, source?.risk_level || 'low')
    }
  })
}

function nodeClasses(status: string, risk: RiskLevel) {
  if (status === 'blocked') return 'border-red-200 bg-red-50 text-red-900'
  if (status === 'waiting') return 'border-amber-200 bg-amber-50 text-amber-900'
  if (status === 'done') {
    return risk === 'critical' || risk === 'high' ? 'border-orange-200 bg-orange-50 text-orange-900' : 'border-green-200 bg-green-50 text-green-900'
  }
  return 'border-sentinel-line bg-white text-sentinel-muted'
}
