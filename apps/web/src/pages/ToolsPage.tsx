import { useMemo, useState } from 'react'
import { Database, Layers3, ShieldAlert } from 'lucide-react'
import { ToolCategoryBar, ToolRiskDonut } from '../charts/SecurityCharts'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { Panel, RiskPill, SourceNote } from '../components/ui'
import { toolGroups, toolText } from '../data/catalog'
import type { ToolDefinition } from '../types'
import { executionModeText, jsonText, safeText } from '../utils/format'

export function ToolsPage({ tools }: { tools: ToolDefinition[] }) {
  const [selectedGroup, setSelectedGroup] = useState('全部')
  const list = tools.length ? tools : fallbackToolList()
  const filteredTools = useMemo(
    () => (selectedGroup === '全部' ? list : list.filter((tool) => toolText[tool.name]?.group === selectedGroup)),
    [list, selectedGroup]
  )
  const readCount = list.filter((tool) => tool.read_only).length
  const dryRunCount = list.filter((tool) => tool.execution_mode === 'dry_run').length
  const confirmCount = list.filter((tool) => tool.requires_confirmation).length
  const rollbackCount = list.filter((tool) => tool.supports_rollback).length
  const source = tools.length ? '/api/tools 实时返回' : '随包工具目录'

  return (
    <div className="space-y-3">
      <PageToolbar conclusion="工具注册与执行边界：只读、预演、确认和回滚能力统一纳入审计。">
        <BoundaryStat label="总数" value={list.length} tone="cyan" />
        <BoundaryStat label="只读工具" value={readCount} tone="green" />
        <BoundaryStat label="dry-run 工具" value={dryRunCount} tone="amber" />
        <BoundaryStat label="需确认工具" value={confirmCount} tone="red" />
        <BoundaryStat label="可回滚工具" value={rollbackCount} tone="blue" />
      </PageToolbar>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="工具分类柱状图" icon={Layers3} className="col-span-12 xl:col-span-7">
          <ToolCategoryBar tools={list} height={220} />
          <SourceNote>{source} · 分类来自工具注册表</SourceNote>
        </Panel>
        <Panel title="工具风险分布" icon={ShieldAlert} className="col-span-12 xl:col-span-5">
          <ToolRiskDonut tools={list} height={220} />
          <SourceNote>{source} · 风险级别来自工具注册元数据</SourceNote>
        </Panel>
      </section>

      <Panel
        title="紧凑工具表格"
        icon={Database}
        action={
          <div className="flex max-w-[760px] flex-wrap gap-2">
            {['全部', ...toolGroups].map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`h-7 rounded-md border px-2 text-xs font-semibold transition ${
                  selectedGroup === group ? 'border-sentinel-cyan bg-cyan-50 text-sentinel-cyan' : 'border-sentinel-line bg-white text-sentinel-muted hover:border-sentinel-cyan'
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        }
      >
        <ToolGroupTable tools={filteredTools} />
      </Panel>
    </div>
  )
}

function ToolGroupTable({ tools }: { tools: ToolDefinition[] }) {
  return (
    <div className="max-h-[275px] overflow-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-sentinel-line text-xs text-sentinel-muted">
            <th className="px-3 py-2 font-semibold">工具</th>
            <th className="px-3 py-2 font-semibold">说明</th>
            <th className="px-3 py-2 font-semibold">风险</th>
            <th className="px-3 py-2 font-semibold">执行边界</th>
            <th className="px-3 py-2 font-semibold">确认</th>
            <th className="px-3 py-2 font-semibold">回滚</th>
            <th className="px-3 py-2 font-semibold">Schema</th>
          </tr>
        </thead>
        <tbody>
          {tools.map((tool) => {
            const meta = toolText[tool.name] || { title: tool.name, description: tool.description, group: '未分组' }
            return (
              <tr key={tool.name} className="border-b border-sentinel-line/70 last:border-0">
                <td className="max-w-[150px] px-3 py-2 font-semibold text-sentinel-ink" title={meta.title}>
                  <span className="block truncate">{meta.title}</span>
                </td>
                <td className="max-w-[260px] px-3 py-2 text-sentinel-muted" title={safeText(meta.description || tool.description)}>
                  <span className="block truncate">{safeText(meta.description || tool.description)}</span>
                </td>
                <td className="px-3 py-2">
                  <RiskPill risk={tool.risk_level} />
                </td>
                <td className="px-3 py-2">
                  <StatusPill tone={tool.read_only || tool.execution_mode === 'dry_run' ? 'green' : 'amber'}>
                    {tool.read_only ? '只读' : executionModeText(tool.execution_mode)}
                  </StatusPill>
                </td>
                <td className="px-3 py-2">
                  <StatusPill tone={tool.requires_confirmation ? 'amber' : 'green'}>{tool.requires_confirmation ? '需确认' : '免确认'}</StatusPill>
                </td>
                <td className="px-3 py-2">
                  <StatusPill tone={tool.supports_rollback ? 'blue' : 'slate'}>{tool.supports_rollback ? '可回滚' : '无回滚'}</StatusPill>
                </td>
                <td className="px-3 py-2">
                  <details className="text-xs">
                    <summary className="cursor-pointer rounded-md border border-sentinel-line bg-slate-50 px-2 py-1 font-medium text-sentinel-ink">
                      查看
                    </summary>
                    <pre className="mt-2 max-h-64 w-[360px] overflow-auto rounded-lg bg-slate-950 p-3 text-slate-100">
                      {jsonText({ input_schema: tool.input_schema, output_schema: tool.output_schema, audit_fields: tool.audit_fields })}
                    </pre>
                  </details>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function BoundaryStat({ label, value, tone }: { label: string; value: number; tone: 'green' | 'cyan' | 'amber' | 'red' | 'blue' }) {
  return (
    <StatusPill tone={tone}>
      {label}：{value}
    </StatusPill>
  )
}

function fallbackToolList(): ToolDefinition[] {
  return Object.keys(toolText).map((name) => ({
    name,
    description: toolText[name].description,
    input_schema: { type: 'object', properties: { mode: { type: 'string' } } },
    output_schema: { type: 'object' },
    risk_level: name.includes('dry_run') || name.includes('rollback') ? 'medium' : 'low',
    read_only: !name.includes('dry_run'),
    requires_confirmation: false,
    supports_rollback: name.includes('dry_run') || name.includes('rollback'),
    timeout: 5,
    execution_mode: name.includes('dry_run') || name.includes('rollback') ? 'dry_run' : 'read_only',
    audit_fields: ['trace_id', 'tool_name', 'execution_mode']
  }))
}
