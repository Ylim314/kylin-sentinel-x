import { useCallback, useEffect, useMemo, useState } from 'react'
import { DashboardPage } from './pages/DashboardPage'
import { AgentPage } from './pages/AgentPage'
import { PolicyPage } from './pages/PolicyPage'
import { ToolsPage } from './pages/ToolsPage'
import { AuditPage } from './pages/AuditPage'
import { ReportsPage } from './pages/ReportsPage'
import { DemosPage } from './pages/DemosPage'
import { ValidationPage } from './pages/ValidationPage'
import { AppShell } from './layout/AppShell'
import { api } from './services/api'
import { fallbackHealth, fallbackModelStatus, fallbackOverview, initialPolicy } from './services/fallbacks'
import { buildTraceSummaries } from './services/adapters'
import { defaultAgentInstruction, defaultPolicyInput } from './data/catalog'
import type {
  AgentRunResponse,
  AuditEvent,
  HealthResponse,
  ModelPlanResponse,
  ModelStatus,
  Overview,
  PageKey,
  PolicyResult,
  ReportResponse,
  ToolDefinition
} from './types'
import { errorMessage, formatRuntimeMode, toFileUrl } from './utils/format'

function App() {
  const [activePage, setActivePage] = useState<PageKey>('dashboard')
  const [health, setHealth] = useState<HealthResponse>(fallbackHealth)
  const [overview, setOverview] = useState<Overview>(fallbackOverview)
  const [tools, setTools] = useState<ToolDefinition[]>([])
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([])
  const [modelStatus, setModelStatus] = useState<ModelStatus>(fallbackModelStatus)
  const [modelPlan, setModelPlan] = useState<ModelPlanResponse | null>(null)
  const [agentInstruction, setAgentInstruction] = useState(defaultAgentInstruction)
  const [agentRun, setAgentRun] = useState<AgentRunResponse | null>(null)
  const [policyInput, setPolicyInput] = useState(defaultPolicyInput)
  const [policyResult, setPolicyResult] = useState<PolicyResult>(initialPolicy)
  const [policyAuditRun, setPolicyAuditRun] = useState<AgentRunResponse | null>(null)
  const [traceInput, setTraceInput] = useState('')
  const [selectedTraceId, setSelectedTraceId] = useState('')
  const [traceEvents, setTraceEvents] = useState<AuditEvent[]>([])
  const [reports, setReports] = useState<Record<string, ReportResponse>>({})
  const [lastReport, setLastReport] = useState<ReportResponse | null>(null)
  const [status, setStatus] = useState('正在连接后端接口')
  const [apiError, setApiError] = useState('')
  const [loadingAction, setLoadingAction] = useState('')

  const runtimeMode = formatRuntimeMode(String(overview.host_info.mode || health.mode || overview.mode))
  const apiConnected = health.status === 'ok' && !apiError
  const traceSummaries = useMemo(() => buildTraceSummaries(auditEvents), [auditEvents])
  const selectedTraceSummary = useMemo(
    () => traceSummaries.find((item) => item.traceId === selectedTraceId) || null,
    [selectedTraceId, traceSummaries]
  )

  const refreshAuditOnly = useCallback(async () => {
    const eventData = await api.auditEvents()
    setAuditEvents(eventData.events)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const [healthData, overviewData, toolData, eventData, modelData] = await Promise.all([
        api.health(),
        api.overview(),
        api.tools(),
        api.auditEvents(),
        api.modelStatus()
      ])
      setHealth(healthData)
      setOverview(overviewData)
      setTools(toolData.tools)
      setAuditEvents(eventData.events)
      setModelStatus(modelData)
      setApiError('')
      setStatus('后端接口已连接，页面数据来自 API')
      if (!selectedTraceId && eventData.events[0]?.trace_id) {
        setSelectedTraceId(eventData.events[0].trace_id)
        setTraceInput(eventData.events[0].trace_id)
      }
    } catch (error) {
      setApiError(errorMessage(error))
      setHealth(fallbackHealth)
      setStatus('后端接口未连接；当前显示页面结构和随包证据')
    }
  }, [selectedTraceId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const runAgent = async (instruction = agentInstruction) => {
    setLoadingAction('agent')
    setAgentInstruction(instruction)
    try {
      const result = await api.runAgent(instruction, runtimeMode)
      setAgentRun(result)
      setTraceInput(result.trace_id)
      setSelectedTraceId(result.trace_id)
      setTraceEvents(result.events)
      setStatus(result.blocked ? 'Agent 已完成拦截，审计链已记录' : 'Agent 执行完成，审计链已记录')
      setActivePage('agent')
      await refreshAuditOnly()
    } catch (error) {
      setStatus(`Agent 接口调用失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const runModelTest = async (instruction = agentInstruction) => {
    setLoadingAction('model')
    setAgentInstruction(instruction)
    try {
      const result = await api.modelTest(instruction)
      const latestStatus = await api.modelStatus()
      setModelPlan(result)
      setModelStatus(latestStatus)
      setStatus(result.fallback_used ? 'DeepSeek 规划接口已返回，当前使用确定性规划兜底' : 'DeepSeek 规划验证完成，未使用兜底')
      setActivePage('agent')
    } catch (error) {
      setStatus(`DeepSeek 规划接口调用失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const runPolicy = async () => {
    setLoadingAction('policy')
    try {
      const result = await api.policyCheck(policyInput)
      setPolicyResult(result)
      const auditRun = await api.runAgent(policyInput, runtimeMode)
      setPolicyAuditRun(auditRun)
      setTraceInput(auditRun.trace_id)
      setSelectedTraceId(auditRun.trace_id)
      setTraceEvents(auditRun.events)
      setStatus(result.allow ? '策略检查通过，审计链已记录' : '策略检查已拦截，审计链已记录')
      await refreshAuditOnly()
    } catch (error) {
      setStatus(`策略护栏接口调用失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const loadTrace = async (traceId = traceInput.trim()) => {
    if (!traceId) return
    setActivePage('audit')
    setLoadingAction('trace')
    try {
      const result = await api.trace(traceId)
      setTraceEvents(result.events)
      setTraceInput(result.trace_id)
      setSelectedTraceId(result.trace_id)
      setStatus(`Trace ID 已加载：${result.count} 条审计事件`)
    } catch (error) {
      setStatus(`Trace ID 加载失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const generateReport = async (traceId?: string) => {
    const resolvedTraceId = traceId || traceInput.trim() || agentRun?.trace_id || policyAuditRun?.trace_id || selectedTraceId || null
    setLoadingAction('report')
    try {
      const report = await api.report(resolvedTraceId)
      setLastReport(report)
      setReports((current) => ({ ...current, [report.trace_id]: report }))
      setTraceInput(report.trace_id === 'empty' ? '' : report.trace_id)
      setStatus(`报告已生成：${report.event_count} 条事件，HTML/JSONL 已写入 artifacts/reports`)
      setActivePage('reports')
      return report
    } catch (error) {
      setStatus(`报告生成失败：${errorMessage(error)}`)
      return null
    } finally {
      setLoadingAction('')
    }
  }

  const openReport = async (traceId: string) => {
    const report = reports[traceId] || (await generateReport(traceId))
    if (report?.html_path) {
      window.open(toFileUrl(report.html_path), '_blank', 'noopener,noreferrer')
    }
  }

  const runDemoAndReport = async (instruction: string) => {
    setLoadingAction('demo')
    try {
      const result = await api.runAgent(instruction, runtimeMode)
      setAgentRun(result)
      setTraceInput(result.trace_id)
      setSelectedTraceId(result.trace_id)
      setTraceEvents(result.events)
      const report = await api.report(result.trace_id)
      setLastReport(report)
      setReports((current) => ({ ...current, [result.trace_id]: report }))
      setStatus('演示场景已完成，Trace 已写入审计链')
      setActivePage('agent')
      await refreshAuditOnly()
    } catch (error) {
      setStatus(`演示场景执行失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const resetDemo = async () => {
    setLoadingAction('reset')
    try {
      await api.resetDemo()
      setAgentRun(null)
      setPolicyAuditRun(null)
      setTraceEvents([])
      setAuditEvents([])
      setTraceInput('')
      setSelectedTraceId('')
      setLastReport(null)
      setReports({})
      setStatus('演示审计事件已重置，系统状态和样例日志未改变')
      await refresh()
    } catch (error) {
      setStatus(`演示重置失败：${errorMessage(error)}`)
    } finally {
      setLoadingAction('')
    }
  }

  const content = {
    dashboard: (
      <DashboardPage
        overview={overview}
        tools={tools}
        modelStatus={modelStatus}
        traceSummaries={traceSummaries}
        apiConnected={apiConnected}
        openAgent={() => setActivePage('agent')}
        openValidation={() => setActivePage('validation')}
      />
    ),
    agent: (
      <AgentPage
        instruction={agentInstruction}
        setInstruction={setAgentInstruction}
        runAgent={() => void runAgent()}
        runModelTest={() => void runModelTest()}
        runScenario={(instruction) => void runAgent(instruction)}
        agentRun={agentRun}
        modelPlan={modelPlan}
        modelStatus={modelStatus}
        loadingAction={loadingAction}
      />
    ),
    policy: (
      <PolicyPage
        input={policyInput}
        setInput={setPolicyInput}
        result={policyResult}
        auditRun={policyAuditRun}
        runPolicy={() => void runPolicy()}
        loading={loadingAction === 'policy'}
      />
    ),
    tools: <ToolsPage tools={tools} />,
    audit: (
      <AuditPage
        summaries={traceSummaries}
        selectedTrace={selectedTraceSummary}
        traceEvents={traceEvents}
        traceInput={traceInput}
        setTraceInput={setTraceInput}
        loadTrace={() => void loadTrace()}
        selectTrace={(traceId) => void loadTrace(traceId)}
        generateReport={(traceId) => void generateReport(traceId)}
        loading={loadingAction === 'trace'}
      />
    ),
    reports: (
      <ReportsPage
        summaries={traceSummaries}
        reports={reports}
        lastReport={lastReport}
        traceInput={traceInput}
        setTraceInput={setTraceInput}
        generateReport={() => void generateReport()}
        openReport={(traceId) => void openReport(traceId)}
        runDemoAndReport={(instruction) => void runDemoAndReport(instruction)}
        loading={loadingAction === 'report'}
      />
    ),
    demos: (
      <DemosPage
        runScenario={(instruction) => void runDemoAndReport(instruction)}
        runModelTest={(instruction) => void runModelTest(instruction)}
        resetDemo={() => void resetDemo()}
        openPage={setActivePage}
        loadingAction={loadingAction}
        latestTraceId={agentRun?.trace_id || selectedTraceId}
      />
    ),
    validation: (
      <ValidationPage
        health={health}
        overview={overview}
        tools={tools}
        modelStatus={modelStatus}
        modelPlan={modelPlan}
        traceSummaries={traceSummaries}
        runModelTest={() => void runModelTest(defaultAgentInstruction)}
        apiConnected={apiConnected}
      />
    )
  }[activePage]

  return (
    <AppShell
      activePage={activePage}
      setActivePage={setActivePage}
      health={health}
      overview={overview}
      modelStatus={modelStatus}
      apiConnected={apiConnected}
      status={status}
      onRefresh={() => void refresh()}
      onGenerateReport={() => void generateReport()}
    >
      {content}
    </AppShell>
  )
}

export default App
