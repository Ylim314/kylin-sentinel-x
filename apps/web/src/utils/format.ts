import type { RiskLevel } from '../types'
import { graphLabelMap, taskTypeLabels, toolText } from '../data/catalog'

export function riskText(risk: RiskLevel | string) {
  const map: Record<string, string> = {
    low: '低风险',
    medium: '中风险',
    high: '高风险',
    critical: '严重'
  }
  return map[risk] || '未识别风险'
}

export function statusText(status: string) {
  const map: Record<string, string> = {
    pending: '待执行',
    done: '已完成',
    blocked: '已拦截',
    waiting: '待审批',
    failed: '失败'
  }
  return map[status] || safeText(status, '待执行')
}

export function stepLabel(step: string) {
  return graphLabelMap[step] || safeText(step)
}

export function executionModeText(mode: string) {
  const map: Record<string, string> = {
    read_only: '只读',
    dry_run: 'dry-run 预演',
    report: '报告',
    blocked: '已拦截',
    approval_required: '需审批',
    demo_mode: '演示模式',
    real_readonly_mode: '真实只读'
  }
  return map[mode] || safeText(mode)
}

export function taskTypeText(taskType: string) {
  return taskTypeLabels[taskType] || safeText(taskType, '未返回任务类型')
}

export function toolTitle(toolName: string | null | undefined) {
  if (!toolName) return '未调用工具'
  return toolText[toolName]?.title || toolName
}

export function safeText(value: unknown, fallback = '未返回') {
  if (value === null || value === undefined || value === '') return fallback
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : fallback
  if (typeof value === 'string') return value
  return jsonText(value)
}

export function safeNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function jsonText(value: unknown) {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return '无法序列化的数据'
  }
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '未知错误'
}

export function formatDateTime(value: string) {
  if (!value) return '等待生成'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function formatRuntimeMode(mode: string) {
  if (mode === 'demo' || mode === 'demo_mode') return 'demo_mode'
  if (mode === 'real' || mode === 'real_mode' || mode === 'real_readonly' || mode === 'real_readonly_mode') return 'real_readonly_mode'
  if (mode === 'real_write' || mode === 'real_write_mode') return 'real_write_mode'
  return mode || 'demo_mode'
}

export function toFileUrl(path: string) {
  if (/^https?:\/\//i.test(path) || path.startsWith('file://')) return path
  const normalized = path.replace(/\\/g, '/')
  if (/^[A-Za-z]:\//.test(normalized)) return `file:///${normalized}`
  if (normalized.startsWith('/')) return `file://${normalized}`
  return normalized
}

export async function copyText(value: string) {
  if (!value) return
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
  }
}
