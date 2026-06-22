import type {
  AgentRunResponse,
  AuditEvent,
  HealthResponse,
  ModelPlanResponse,
  ModelStatus,
  Overview,
  PolicyResult,
  ReportResponse,
  ToolDefinition
} from '../types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init
  })
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`)
  }
  return (await response.json()) as T
}

export const api = {
  health: () => request<HealthResponse>('/health'),
  overview: () => request<Overview>('/api/system/overview'),
  tools: () => request<{ tools: ToolDefinition[]; count: number }>('/api/tools'),
  policyCheck: (instruction: string) =>
    request<PolicyResult>('/api/policy/check', {
      method: 'POST',
      body: JSON.stringify({ instruction, execution_mode: 'read_only' })
    }),
  runAgent: (instruction: string, mode = 'demo_mode', plannerProvider: 'auto' | 'rule_based' | 'deepseek' = 'rule_based') =>
    request<AgentRunResponse>('/api/agent/run', {
      method: 'POST',
      body: JSON.stringify({ instruction, mode, planner_provider: plannerProvider })
    }),
  auditEvents: () => request<{ events: AuditEvent[]; count: number }>('/api/audit/events?limit=100'),
  trace: (traceId: string) => request<{ events: AuditEvent[]; count: number; trace_id: string }>(`/api/audit/trace/${traceId}`),
  report: (traceId: string | null) =>
    request<ReportResponse>('/api/report/generate', {
      method: 'POST',
      body: JSON.stringify({ trace_id: traceId })
    }),
  modelStatus: () => request<ModelStatus>('/api/model/status'),
  modelTest: (instruction: string) =>
    request<ModelPlanResponse>('/api/model/test', {
      method: 'POST',
      body: JSON.stringify({ instruction })
    }),
  resetDemo: () => request<{ status: string; mode: string; message: string }>('/api/demo/reset', { method: 'POST' })
}
