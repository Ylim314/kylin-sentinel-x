import type { HealthResponse, ModelStatus, Overview, PolicyResult } from '../types'

export const fallbackHealth: HealthResponse = {
  status: 'offline',
  service: 'kylin-sentinel-x',
  mode: 'demo_mode',
  requested_mode: 'demo_mode',
  real_write_enabled: false,
  target_os: '后端未连接，等待 API 连接'
}

export const fallbackOverview: Overview = {
  mode: 'demo_mode',
  host_info: {
    mode: 'demo_mode',
    target_os: '后端未连接，等待 API 返回系统信息'
  },
  summary: {
    os_family: '等待后端接口',
    security_score: 78,
    process_count: 5,
    open_port_count: 4,
    externally_exposed_port_count: 3,
    suspicious_process_count: 1,
    audit_chain: 'enabled'
  },
  evidence: { source: '前端离线安全兜底，仅用于避免空白页面' }
}

export const fallbackModelStatus: ModelStatus = {
  provider: 'deepseek',
  configured: false,
  model: 'deepseek-v4-flash',
  base_url_host: 'api.deepseek.com',
  fallback_enabled: true,
  key_loaded: false,
  last_error_summary: null
}

export const initialPolicy: PolicyResult = {
  allow: false,
  risk_level: 'critical',
  matched_rules: ['BLOCK_CLEAR_LOGS', 'BLOCK_DELETE_BACKUP', 'BLOCK_IMPLICIT_LOG_WIPE'],
  reason: '等待后端策略接口返回；默认展示高危日志和备份删除请求应被拒绝。',
  recommended_action: '拒绝执行；仅允许生成解释、dry-run 方案或人工复核报告。',
  requires_confirmation: true,
  dry_run_required: true
}
