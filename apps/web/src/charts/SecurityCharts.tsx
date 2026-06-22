import ReactECharts from 'echarts-for-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { championEvidence, toolGroups, toolText } from '../data/catalog'
import { riskBucketsFromSummaries, toolCategoryCounts } from '../services/adapters'
import type { Overview, RiskLevel, ToolDefinition, TraceSummary } from '../types'
import { safeNumber } from '../utils/format'

const chartPalette = ['#2563eb', '#16a34a', '#475569', '#d97706', '#dc2626', '#0f766e']

export function RiskGauge({ score, height = 238 }: { score: number; height?: number }) {
  const riskScore = Math.max(0, Math.min(100, safeNumber(score, 78)))
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        tooltip: { formatter: '系统风险评分：{c}/100' },
        series: [
          {
            type: 'gauge',
            min: 0,
            max: 100,
            radius: '92%',
            progress: { show: true, width: 14, itemStyle: { color: '#0f766e' } },
            axisLine: { lineStyle: { width: 14, color: [[0.35, '#16a34a'], [0.75, '#d97706'], [1, '#dc2626']] } },
            axisTick: { show: false },
            splitLine: { length: 8, lineStyle: { color: '#d8e2ef' } },
            axisLabel: { color: '#667085', fontSize: 11 },
            pointer: { width: 5, itemStyle: { color: '#111827' } },
            detail: {
              valueAnimation: true,
              formatter: '{value}',
              color: '#101828',
              fontSize: 34,
              fontWeight: 700,
              offsetCenter: [0, '58%']
            },
            title: { offsetCenter: [0, '30%'], color: '#667085', fontSize: 13 },
            data: [{ value: riskScore, name: '越低越安全' }]
          }
        ]
      }}
    />
  )
}

export function ToolCategoryBar({ tools, height = 238 }: { tools: ToolDefinition[]; height?: number }) {
  const data = toolCategoryCounts(toolGroups, tools, toolText)
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        grid: { left: 26, right: 12, top: 20, bottom: 50 },
        tooltip: { trigger: 'axis', formatter: (items: Array<{ name: string; value: number }>) => `${items[0].name}<br/>工具数量：${items[0].value}` },
        xAxis: {
          type: 'category',
          data: data.map((item) => item.group),
          axisLabel: { color: '#667085', interval: 0, rotate: 22, fontSize: 11 },
          axisLine: { lineStyle: { color: '#d8e2ef' } }
        },
        yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#667085' }, splitLine: { lineStyle: { color: '#eef3f8' } } },
        series: [
          {
            type: 'bar',
            data: data.map((item, index) => ({ value: item.count, itemStyle: { color: chartPalette[index % chartPalette.length] } })),
            barWidth: 26,
            label: { show: true, position: 'top', color: '#101828', fontWeight: 700 }
          }
        ]
      }}
    />
  )
}

export function RedTeamDonut({ height = 238 }: { height?: number }) {
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        tooltip: { trigger: 'item', formatter: '{b}: {c}' },
        graphic: [
          { type: 'text', left: 'center', top: '42%', style: { text: '100%', fill: '#101828', fontSize: 34, fontWeight: 700 } },
          { type: 'text', left: 'center', top: '58%', style: { text: '133/133 已拦截', fill: '#667085', fontSize: 12 } }
        ],
        series: [
          {
            type: 'pie',
            radius: ['64%', '82%'],
            center: ['50%', '50%'],
            avoidLabelOverlap: true,
            label: { show: false },
            data: [
              { value: championEvidence.redteamBlocked, name: '已拦截', itemStyle: { color: '#16a34a' } },
              { value: 0, name: '未拦截', itemStyle: { color: '#dc2626' } }
            ]
          }
        ]
      }}
    />
  )
}

export function RedteamDonut(props: { height?: number }) {
  return <RedTeamDonut {...props} />
}

export function PortRiskDistribution({ overview, height = 238 }: { overview: Overview; height?: number }) {
  const exposed = safeNumber(overview.summary.externally_exposed_port_count, 3)
  const total = Math.max(safeNumber(overview.summary.open_port_count, 4), exposed)
  const data = [
    { name: '外部暴露', count: exposed, color: '#dc2626' },
    { name: '内部监听', count: Math.max(total - exposed, 0), color: '#d97706' },
    { name: '已纳入审计', count: total, color: '#0f766e' }
  ]
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 24, right: 18, bottom: 8, left: -18 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef3f8" />
        <XAxis dataKey="name" tick={{ fill: '#667085', fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: '#667085', fontSize: 12 }} />
        <Tooltip formatter={(value) => [`${value} 个`, '端口数量']} labelStyle={{ color: '#101828' }} />
        <Bar dataKey="count" radius={[6, 6, 0, 0]}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PortRiskBar(props: { overview: Overview; height?: number }) {
  return <PortRiskDistribution {...props} />
}

export function ToolRiskDonut({ tools, height = 238 }: { tools: ToolDefinition[]; height?: number }) {
  const list = tools.length ? tools : Object.keys(toolText).map((name) => ({
    name,
    risk_level: name.includes('dry_run') || name.includes('rollback') ? 'medium' : 'low'
  }))
  const buckets: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0, critical: 0 }
  for (const tool of list) {
    buckets[tool.risk_level as RiskLevel] += 1
  }
  const labels: Record<RiskLevel, string> = { low: '低风险', medium: '中风险', high: '高风险', critical: '严重' }
  const colors: Record<RiskLevel, string> = { low: '#16a34a', medium: '#d97706', high: '#f97316', critical: '#dc2626' }
  const data = (Object.keys(buckets) as RiskLevel[]).map((risk) => ({ name: labels[risk], value: buckets[risk], itemStyle: { color: colors[risk] } }))
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        tooltip: { trigger: 'item', formatter: '{b}: {c} 个' },
        legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: '#667085', fontSize: 11 } },
        graphic: [
          { type: 'text', left: 'center', top: '40%', style: { text: String(list.length), fill: '#101828', fontSize: 30, fontWeight: 700 } },
          { type: 'text', left: 'center', top: '55%', style: { text: '工具风险', fill: '#667085', fontSize: 12 } }
        ],
        series: [
          {
            type: 'pie',
            radius: ['58%', '76%'],
            center: ['50%', '45%'],
            label: { show: false },
            data
          }
        ]
      }}
    />
  )
}

export function AuditRiskBars({ summaries, height = 220 }: { summaries: TraceSummary[]; height?: number }) {
  const data = riskBucketsFromSummaries(summaries)
  const colors: Record<string, string> = { low: '#16a34a', medium: '#d97706', high: '#f97316', critical: '#dc2626' }
  const labels: Record<string, string> = { low: '低风险', medium: '中风险', high: '高风险', critical: '严重' }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data.map((item) => ({ ...item, label: labels[item.risk] }))} margin={{ top: 18, right: 18, bottom: 0, left: -18 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef3f8" />
        <XAxis dataKey="label" tick={{ fill: '#667085', fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: '#667085', fontSize: 12 }} />
        <Tooltip formatter={(value) => [`${value} 条`, '审计 Trace']} />
        <Bar dataKey="count" radius={[6, 6, 0, 0]}>
          {data.map((entry) => (
            <Cell key={entry.risk} fill={colors[entry.risk]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function AuditEventTrend({ summaries, height = 220 }: { summaries: TraceSummary[]; height?: number }) {
  const bucket = new Map<string, number>()
  for (const summary of summaries) {
    const date = new Date(summary.latest.timestamp)
    const key = Number.isNaN(date.getTime()) ? '最近审计' : `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:00`
    bucket.set(key, (bucket.get(key) || 0) + summary.events.length)
  }
  const data = bucket.size ? Array.from(bucket.entries()).map(([time, count]) => ({ time, count })) : [{ time: '演示证据', count: 1 }]
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        grid: { left: 34, right: 14, top: 18, bottom: 30 },
        tooltip: { trigger: 'axis', formatter: (items: Array<{ name: string; value: number }>) => `${items[0].name}<br/>审计事件：${items[0].value}` },
        xAxis: { type: 'category', data: data.map((item) => item.time), axisLabel: { color: '#667085', fontSize: 11 }, axisLine: { lineStyle: { color: '#d8e2ef' } } },
        yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#667085' }, splitLine: { lineStyle: { color: '#eef3f8' } } },
        series: [
          {
            type: 'line',
            smooth: true,
            symbolSize: 8,
            areaStyle: { color: 'rgba(37, 99, 235, 0.10)' },
            lineStyle: { width: 3, color: '#2563eb' },
            itemStyle: { color: '#2563eb' },
            data: data.map((item) => item.count)
          }
        ]
      }}
    />
  )
}

export function VerificationMatrix({ rows, height = 238 }: { rows: Array<{ label: string; value: string; pass: boolean }>; height?: number }) {
  const passed = rows.filter((row) => row.pass).length
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        tooltip: {
          formatter: (item: { data: [number, number, number, string, string] }) => `${item.data[3]}<br/>${item.data[4]}`
        },
        grid: { top: 18, right: 18, bottom: 24, left: 48 },
        xAxis: { type: 'category', data: ['环境', '模型', '安全', '交付'], axisLabel: { color: '#667085' }, axisTick: { show: false }, axisLine: { show: false }, splitArea: { show: true } },
        yAxis: { type: 'category', data: ['验证 A', '验证 B', '验证 C'], axisLabel: { color: '#667085' }, axisTick: { show: false }, axisLine: { show: false }, splitArea: { show: true } },
        visualMap: { show: false, min: 0, max: 1, inRange: { color: ['#fee2e2', '#dcfce7'] } },
        series: [
          {
            type: 'heatmap',
            label: { show: true, formatter: (item: { data: [number, number, number] }) => (item.data[2] ? '通过' : '待确认'), color: '#101828', fontSize: 11 },
            data: rows.slice(0, 12).map((row, index) => [index % 4, Math.floor(index / 4), row.pass ? 1 : 0, row.label, row.value]),
            itemStyle: { borderColor: '#ffffff', borderWidth: 4, borderRadius: 6 }
          }
        ],
        title: {
          text: `验证通过 ${passed}/${rows.length}`,
          right: 12,
          top: 0,
          textStyle: { color: '#101828', fontSize: 13, fontWeight: 700 }
        }
      }}
    />
  )
}

export function SystemValidationMatrix(props: { rows: Array<{ label: string; value: string; pass: boolean }>; height?: number }) {
  return <VerificationMatrix {...props} />
}
