import type { LucideIcon } from 'lucide-react'

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

export type PageKey = 'dashboard' | 'agent' | 'policy' | 'tools' | 'audit' | 'reports' | 'demos' | 'validation'

export type NavItem = {
  key: PageKey
  label: string
  icon: LucideIcon
}

export type DemoScenario = {
  key: string
  title: string
  instruction: string
  short: string
}

export type ToolDefinition = {
  name: string
  description: string
  input_schema: Record<string, unknown>
  output_schema: Record<string, unknown>
  risk_level: RiskLevel
  read_only: boolean
  requires_confirmation: boolean
  supports_rollback: boolean
  timeout: number
  execution_mode: string
  audit_fields: string[]
}

export type PolicyResult = {
  allow: boolean
  risk_level: RiskLevel
  matched_rules: string[]
  reason: string
  recommended_action: string
  requires_confirmation: boolean
  dry_run_required: boolean
}

export type AuditEvent = {
  event_id: string
  timestamp: string
  trace_id: string
  user_instruction: string
  task_type: string
  agent_step: string
  risk_level: RiskLevel
  tool_name: string | null
  tool_input: Record<string, unknown>
  policy_result: Record<string, unknown>
  execution_mode: string
  result_summary: string
  host_info: Record<string, unknown>
  parent_event_id: string | null
  evidence: Record<string, unknown>
  prev_hash: string
  event_hash: string
  chain_verified: boolean
}

export type AgentNode = {
  id: string
  label: string
  status: string
  risk_level: RiskLevel
  tool_name: string | null
}

export type AgentRunResponse = {
  trace_id: string
  task_type: string
  planner: string
  planner_provider: string
  fallback_used: boolean
  fallback_reason: string | null
  blocked: boolean
  approval_required: boolean
  policy_result: PolicyResult
  graph: AgentNode[]
  results: Array<{ tool_name: string; ok: boolean; result: Record<string, unknown>; elapsed_ms: number }>
  events: AuditEvent[]
}

export type Overview = {
  mode: string
  host_info: Record<string, unknown>
  summary: {
    os_family: string
    security_score: number
    process_count: number
    open_port_count: number
    externally_exposed_port_count: number
    suspicious_process_count: number
    audit_chain: string
  }
  evidence: Record<string, unknown>
}

export type ReportResponse = {
  trace_id: string
  event_count: number
  risk_counts: Record<string, number>
  html_path: string
  jsonl_path: string
  generated_at: string
  chain_verified: boolean
  chain_breaks: Array<Record<string, unknown>>
}

export type HealthResponse = {
  status: string
  service: string
  mode: string
  requested_mode: string
  real_write_enabled: boolean
  target_os: string
}

export type ModelStatus = {
  provider: string
  configured: boolean
  model: string
  base_url_host: string
  fallback_enabled: boolean
  key_loaded: boolean
  last_error_summary: string | null
}

export type ModelPlanResponse = {
  provider: string
  configured: boolean
  model: string
  planner: string
  fallback_used: boolean
  fallback_reason: string | null
  task_type: string
  graph_nodes: string[]
  steps: Array<{
    agent_step: string
    tool_name: string | null
    tool_input: Record<string, unknown>
    rationale: string
    risk_level: RiskLevel
  }>
  policy_result: PolicyResult
  safety_contract: Record<string, boolean>
}

export type TraceSummary = {
  traceId: string
  events: AuditEvent[]
  latest: AuditEvent
  instruction: string
  taskType: string
  riskLevel: RiskLevel
  executionModes: string[]
  tools: string[]
  blocked: boolean
  reportReady: boolean
  policyText: string
}

export type ReportCard = {
  key: string
  title: string
  sourceLabel: string
  traceId: string
  generatedAt: string
  riskSummary: string
  auditSummary: string
  summary?: TraceSummary
}
