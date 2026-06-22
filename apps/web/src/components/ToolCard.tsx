import type { ToolDefinition } from '../types'
import { toolText } from '../data/catalog'
import { executionModeText, jsonText, safeText } from '../utils/format'
import { Flag, RiskPill } from './ui'

export function ToolCard({ tool }: { tool: ToolDefinition }) {
  const meta = toolText[tool.name] || { title: tool.name, description: tool.description, group: '未分组' }
  return (
    <div className="rounded-lg border border-sentinel-line bg-white p-3 shadow-sm">
      <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-sentinel-ink" title={`${meta.title} · ${tool.name}`}>
            {meta.title}
          </div>
          <div className="mt-1 truncate font-mono text-xs text-sentinel-muted" title={tool.name}>
            {tool.name}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2 xl:justify-end">
          <RiskPill risk={tool.risk_level} />
          <Flag label={tool.read_only ? '只读' : executionModeText(tool.execution_mode)} active={tool.read_only || tool.execution_mode === 'dry_run'} />
          <Flag label={tool.requires_confirmation ? '需确认' : '免确认'} active={tool.requires_confirmation} />
          <Flag label={tool.supports_rollback ? '可回滚' : '无回滚'} active={tool.supports_rollback} />
        </div>
      </div>
      <p className="mt-2 truncate text-sm text-sentinel-muted" title={safeText(meta.description || tool.description)}>
        {safeText(meta.description || tool.description)}
      </p>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer rounded-lg border border-sentinel-line bg-slate-50 px-3 py-2 font-medium text-sentinel-ink transition hover:border-sentinel-cyan">
          Schema · 超时 {tool.timeout}s
        </summary>
        <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 text-slate-100">{jsonText({ input_schema: tool.input_schema, output_schema: tool.output_schema, audit_fields: tool.audit_fields })}</pre>
      </details>
    </div>
  )
}
