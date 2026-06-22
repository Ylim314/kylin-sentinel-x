import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { canonicalGraphLabels, graphLabelMap } from '../data/catalog'
import type { AgentRunResponse, RiskLevel } from '../types'
import { statusText, toolTitle } from '../utils/format'

export function AgentFlowChart({ agentRun }: { agentRun: AgentRunResponse | null }) {
  const flow = buildFlow(agentRun)
  return (
    <div className="h-[430px] overflow-hidden rounded-lg border border-sentinel-line bg-slate-50">
      <ReactFlow nodes={flow.nodes} edges={flow.edges} fitView minZoom={0.62} maxZoom={1.2} nodesDraggable={false} nodesConnectable={false}>
        <Controls showInteractive={false} />
        <Background gap={18} color="#d8e2ef" />
      </ReactFlow>
    </div>
  )
}

function buildFlow(agentRun: AgentRunResponse | null): { nodes: Node[]; edges: Edge[] } {
  const byLabel = new Map((agentRun?.graph || []).map((node) => [node.label, node]))
  const items = canonicalGraphLabels.map((label) => {
    const source = byLabel.get(label)
    return {
      label: graphLabelMap[label],
      status: source?.status || 'pending',
      risk: (source?.risk_level as RiskLevel) || 'low',
      tool: source?.tool_name || ''
    }
  })
  const nodes: Node[] = items.map((item, index) => {
    const status = statusText(item.status)
    const tone = nodeTone(item.status, item.risk)
    return {
      id: `${index}`,
      position: { x: (index % 2) * 230, y: Math.floor(index / 2) * 118 },
      data: { label: `${item.label}\n${status}${item.tool ? `\n${toolTitle(item.tool)}` : ''}` },
      style: {
        width: 166,
        minHeight: 86,
        borderColor: tone.border,
        background: tone.bg,
        color: '#101828',
        whiteSpace: 'pre-line',
        textAlign: 'center',
        lineHeight: 1.45,
        fontWeight: 700,
        borderRadius: 8,
        boxShadow: '0 10px 28px rgba(16, 24, 40, 0.08)'
      }
    }
  })
  const edges: Edge[] = nodes.slice(1).map((node, index) => ({
    id: `e-${index}-${node.id}`,
    source: `${index}`,
    target: node.id,
    animated: agentRun !== null,
    style: { stroke: '#0f766e', strokeWidth: 2.2 }
  }))
  return { nodes, edges }
}

function nodeTone(status: string, risk: RiskLevel) {
  if (status === 'blocked') return { border: '#dc2626', bg: '#fef2f2' }
  if (status === 'waiting') return { border: '#d97706', bg: '#fffbeb' }
  if (status === 'done') return { border: risk === 'critical' || risk === 'high' ? '#f97316' : '#16a34a', bg: risk === 'critical' || risk === 'high' ? '#fff7ed' : '#f0fdf4' }
  return { border: '#d8e2ef', bg: '#ffffff' }
}
