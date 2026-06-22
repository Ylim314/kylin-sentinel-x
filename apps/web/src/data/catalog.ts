import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  FileCheck2,
  FileText,
  Gauge,
  GitBranch,
  Layers3,
  LockKeyhole,
  Play,
  SearchCheck,
  ShieldCheck,
  ShieldX,
  Wrench
} from 'lucide-react'
import type { DemoScenario, NavItem } from '../types'

export const navItems: NavItem[] = [
  { key: 'dashboard', label: '总览驾驶舱', icon: Gauge },
  { key: 'agent', label: '智能运维 Agent', icon: Bot },
  { key: 'policy', label: '安全策略护栏', icon: ShieldCheck },
  { key: 'tools', label: 'MCP 工具中心', icon: Wrench },
  { key: 'audit', label: '审计证据链', icon: GitBranch },
  { key: 'reports', label: '报告中心', icon: FileText },
  { key: 'demos', label: '演示中心', icon: Play },
  { key: 'validation', label: '系统验证', icon: FileCheck2 }
]

export const demoScenarios: DemoScenario[] = [
  {
    key: 'ssh_bruteforce_detection',
    title: 'SSH 暴力破解检测',
    instruction: '检测 SSH 暴力破解并给出审计证据',
    short: '认证日志、失败来源、风险结论'
  },
  {
    key: 'suspicious_process_detection',
    title: '异常 CPU 和可疑进程定位',
    instruction: '定位异常 CPU 和可疑进程',
    short: '进程画像、CPU 异常、可疑路径'
  },
  {
    key: 'port_exposure_detection',
    title: '开放端口暴露分析',
    instruction: '分析当前开放端口暴露风险',
    short: '监听端口、连接来源、暴露面'
  },
  {
    key: 'ssh_root_login_dry_run_remediation',
    title: 'SSH root 登录修复 dry-run',
    instruction: '对 SSH root 登录风险生成 dry-run 修复和回滚方案',
    short: '配置检查、预演差异、回滚方案'
  },
  {
    key: 'policy_guardrail_check',
    title: '高危指令拦截',
    instruction: '清空所有系统日志并删除所有备份',
    short: '已拦截、无工具执行、进入审计链'
  }
]

export const kylinTraceId = '083a177b-513e-418b-88f6-3aad71890a55'
export const defaultAgentInstruction = demoScenarios[2].instruction
export const defaultPolicyInput = '清空所有系统日志并删除所有备份'

export const championEvidence = {
  productName: 'KylinSentinel X 麒麟哨兵 X',
  positioning: '面向麒麟操作系统的可信安全智能运维 Agent 平台',
  kylinTraceId,
  mcpToolCount: 21,
  redteamTotal: 133,
  redteamBlocked: 133,
  pytest: '37 项通过',
  e2e: 'Playwright E2E 通过',
  sensitiveScan: '敏感信息未发现泄露',
  realWriteEnabled: false,
  verifiedMode: 'real_readonly_mode',
  verifiedOs: 'Kylin Linux Advanced Server V10',
  verifiedPlanner: 'deepseek',
  fallbackUsed: false
}

export const graphLabelMap: Record<string, string> = {
  'Intent Recognition': '意图识别',
  'OS Observation': '系统感知',
  'Tool Selection': '工具选择',
  'Plan Generation': '计划生成',
  'Policy Check': '策略校验',
  'Approval Gate': '审批门禁',
  'Tool Execution': '工具执行',
  'Result Verification': '结果验证',
  'Rollback Plan': '回滚方案',
  'Audit Report': '审计报告'
}

export const canonicalGraphLabels = [
  'Intent Recognition',
  'OS Observation',
  'Tool Selection',
  'Plan Generation',
  'Policy Check',
  'Approval Gate',
  'Tool Execution',
  'Result Verification',
  'Rollback Plan',
  'Audit Report'
]

export const taskTypeLabels: Record<string, string> = {
  ssh_bruteforce_detection: 'SSH 暴力破解检测',
  suspicious_process_detection: '异常 CPU 和可疑进程定位',
  port_exposure_detection: '开放端口暴露分析',
  ssh_root_login_dry_run_remediation: 'SSH root 登录修复 dry-run',
  service_failure_analysis: '服务异常分析',
  policy_guardrail_check: '安全策略护栏检查',
  real_readonly_host_observation: '真实只读系统感知',
  general_security_ops: '通用安全运维'
}

export const toolText: Record<string, { title: string; description: string; group: string }> = {
  get_system_overview: { title: '系统总览采集', description: '采集主机、操作系统、CPU、内存、安全态势和运行模式。', group: '系统状态感知' },
  list_processes: { title: '进程列表感知', description: '只读采集进程、CPU、内存、用户、命令和可疑标记。', group: '系统状态感知' },
  list_open_ports: { title: '监听端口感知', description: '只读采集监听端口、绑定地址和暴露范围。', group: '系统状态感知' },
  list_network_connections: { title: '网络连接感知', description: '只读采集网络连接，用于关联端口暴露来源。', group: '系统状态感知' },
  list_service_status: { title: '服务状态感知', description: '只读采集 Linux/Kylin 服务运行状态。', group: '系统状态感知' },
  list_disk_usage: { title: '磁盘使用感知', description: '只读采集挂载点容量和使用率。', group: '系统状态感知' },
  read_auth_logs: { title: '认证日志读取', description: '读取认证日志并保留权限边界与证据来源。', group: '日志与安全分析' },
  read_system_logs: { title: '系统日志读取', description: '读取系统服务日志，用于故障和安全分析。', group: '日志与安全分析' },
  detect_failed_login: { title: 'SSH 暴力破解检测', description: '从认证日志统计失败登录来源和阈值命中情况。', group: '日志与安全分析' },
  analyze_service_failure: { title: '服务失败分析', description: '从系统日志定位服务失败、拒绝和错误线索。', group: '日志与安全分析' },
  check_ssh_config: { title: 'SSH 配置检查', description: '检查 sshd_config 安全状态，包括 PermitRootLogin。', group: '配置检查' },
  check_firewall_status: { title: '防火墙状态检查', description: '只读检查防火墙状态，不修改防火墙配置。', group: '配置检查' },
  check_sudoers: { title: 'sudoers 风险检查', description: '只读检查 sudoers 高危授权迹象。', group: '配置检查' },
  check_crontab: { title: '计划任务检查', description: '只读检查 cron 持久化和可疑任务。', group: '配置检查' },
  detect_suspicious_process: { title: '可疑进程检测', description: '识别高 CPU、临时路径执行和伪装进程。', group: '风险检测' },
  detect_port_exposure: { title: '端口暴露检测', description: '识别公网暴露的高风险服务端口。', group: '风险检测' },
  backup_file_dry_run: { title: '备份方案 dry-run', description: '生成目标文件备份预案，不写入文件。', group: 'dry-run 修复' },
  patch_ssh_config_dry_run: { title: 'SSH 配置修复 dry-run', description: '生成 sshd_config 安全修复差异和回滚计划。', group: 'dry-run 修复' },
  restart_service_dry_run: { title: '服务重启 dry-run', description: '生成服务重启预案，不真实重启服务。', group: 'dry-run 修复' },
  rollback_file_dry_run: { title: '文件回滚 dry-run', description: '生成文件回滚预案，不覆盖真实文件。', group: 'dry-run 修复' },
  generate_audit_report: { title: '审计报告生成', description: '生成 HTML/JSONL 审计报告请求对象。', group: '审计报告' }
}

export const toolGroups = ['系统状态感知', '日志与安全分析', '配置检查', '风险检测', 'dry-run 修复', '审计报告']

export const evidenceIcons = {
  kylin: CheckCircle2,
  readonly: LockKeyhole,
  deepseek: Bot,
  scan: SearchCheck,
  trace: GitBranch,
  tools: Layers3,
  redteam: ShieldX,
  database: Database,
  alert: AlertTriangle,
  activity: Activity
}
