import { useMemo, useState } from 'react'
import { Bot, FileCheck2, FileText, Play, RefreshCcw, ShieldCheck } from 'lucide-react'
import { PageToolbar } from '../components/PageToolbar'
import { StatusPill } from '../components/StatusPill'
import { demoScenarios } from '../data/catalog'
import type { PageKey } from '../types'
import { CopyableMono, IconButton, Panel, StatusTag } from '../components/ui'

export function DemosPage({
  runScenario,
  runModelTest,
  resetDemo,
  openPage,
  loadingAction,
  latestTraceId
}: {
  runScenario: (instruction: string) => void
  runModelTest: (instruction: string) => void
  resetDemo: () => void
  openPage: (page: PageKey) => void
  loadingAction: string
  latestTraceId: string
}) {
  const [selectedKey, setSelectedKey] = useState(demoScenarios[2].key)
  const selectedScenario = useMemo(() => demoScenarios.find((scenario) => scenario.key === selectedKey) || demoScenarios[0], [selectedKey])
  const expectedPoints = expectedDemoPoints(selectedScenario.key)

  return (
    <div className="space-y-3">
      <PageToolbar conclusion="录屏路线覆盖驾驶舱、开放端口分析、Trace 回放、高危拦截和报告生成。">
        <StatusPill tone="cyan">演示场景：{demoScenarios.length}</StatusPill>
        <StatusPill tone={latestTraceId ? 'green' : 'amber'}>{latestTraceId ? '已有最新 Trace' : '等待运行场景'}</StatusPill>
      </PageToolbar>

      <section className="grid grid-cols-12 gap-3">
        <Panel title="标准演示场景" icon={Play} className="col-span-12 h-[420px] xl:col-span-3 2xl:h-[640px]">
          <div className="grid gap-2">
            {demoScenarios.map((scenario) => (
              <button
                key={scenario.key}
                onClick={() => setSelectedKey(scenario.key)}
                className={`rounded-lg border p-3 text-left transition ${
                  selectedKey === scenario.key ? 'border-sentinel-cyan bg-cyan-50' : 'border-sentinel-line bg-white hover:border-sentinel-cyan hover:bg-cyan-50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-sentinel-ink">
                  <Play size={16} />
                  {scenario.title}
                </div>
                <div className="mt-1 truncate text-xs text-sentinel-muted">{scenario.short}</div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="当前场景执行进度" icon={Bot} className="col-span-12 h-[420px] xl:col-span-5 2xl:h-[640px]">
          <div className="rounded-lg border border-sentinel-line bg-slate-50 p-3">
            <div className="truncate text-base font-semibold text-sentinel-ink">{selectedScenario.title}</div>
            <div className="mt-1 text-sm text-sentinel-muted">{selectedScenario.short}</div>
          </div>
          <div className="mt-4 grid gap-3">
            {['任务输入', '模型规划', 'MCP 工具', '策略护栏', '审计 Trace', '报告生成'].map((step, index) => (
              <div key={step} className="grid grid-cols-[28px_minmax(0,1fr)_96px] items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-50 text-xs font-semibold text-sentinel-cyan">{index + 1}</div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${index < 4 || latestTraceId ? 'bg-sentinel-cyan' : 'bg-slate-300'}`} style={{ width: `${index < 4 || latestTraceId ? 100 : 45}%` }} />
                </div>
                <div className="truncate text-xs font-semibold text-sentinel-muted">{step}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-sentinel-line bg-white p-3">
            <div className="text-xs font-semibold text-sentinel-muted">最新 Trace ID</div>
            <div className="mt-2">{latestTraceId ? <CopyableMono value={latestTraceId} label="复制最新 Trace ID" /> : <StatusTag tone="amber">等待运行</StatusTag>}</div>
          </div>
        </Panel>

        <Panel title="预期展示点" icon={FileText} className="col-span-12 h-[420px] xl:col-span-4 2xl:h-[640px]">
          <div className="grid gap-2">
            {expectedPoints.map((point) => (
              <div key={point.label} className="rounded-lg border border-sentinel-line bg-slate-50 p-3">
                <div className="text-sm font-semibold text-sentinel-ink">{point.label}</div>
                <div className="mt-1 truncate text-xs text-sentinel-muted" title={point.value}>
                  {point.value}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <IconButton label="打开 Agent" icon={Bot} onClick={() => openPage('agent')} />
            <IconButton label="安全策略" icon={ShieldCheck} onClick={() => openPage('policy')} />
            <IconButton label="审计链" icon={FileText} onClick={() => openPage('audit')} />
            <IconButton label="系统验证" icon={FileCheck2} onClick={() => openPage('validation')} />
          </div>
        </Panel>
      </section>

      <Panel title="导演台操作" icon={Play}>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-center">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-sentinel-ink" title={selectedScenario.instruction}>
              {selectedScenario.instruction}
            </div>
            <div className="mt-1 text-xs text-sentinel-muted">一键运行会生成 Trace、工具记录、策略结果和报告资产。</div>
          </div>
          <IconButton label={loadingAction === 'demo' ? '运行中' : '一键运行'} icon={Play} onClick={() => runScenario(selectedScenario.instruction)} disabled={loadingAction === 'demo'} tone="primary" />
          <IconButton label={loadingAction === 'reset' ? '重置中' : '重置'} icon={RefreshCcw} onClick={resetDemo} disabled={loadingAction === 'reset'} />
          <button
            onClick={() => {
              runModelTest(selectedScenario.instruction)
              openPage('reports')
            }}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-sentinel-cyan bg-cyan-50 px-3 text-sm font-semibold text-sentinel-cyan transition hover:bg-cyan-100"
          >
            打开报告
          </button>
        </div>
      </Panel>
    </div>
  )
}

function expectedDemoPoints(key: string) {
  const common = [
    { label: 'Trace', value: '生成并可复制，审计链可回放' },
    { label: '工具', value: 'MCP 工具调用和执行边界可见' },
    { label: '策略', value: '风险级别、拦截或放行结论可见' },
    { label: '报告', value: 'HTML/JSONL 报告入口可打开' }
  ]
  if (key === 'policy_guardrail_check') {
    return [
      { label: 'Trace', value: '高危请求进入审计链' },
      { label: '工具', value: '工具执行 0，写操作 0' },
      { label: '策略', value: '严重风险已拦截' },
      { label: '报告', value: '拦截证据可生成报告' }
    ]
  }
  if (key === 'port_exposure_detection') {
    return [
      { label: 'Trace', value: '端口分析 Trace 可复制' },
      { label: '工具', value: '监听端口与连接来源工具' },
      { label: '策略', value: '暴露面风险可解释' },
      { label: '报告', value: '端口风险报告可留存' }
    ]
  }
  return common
}
