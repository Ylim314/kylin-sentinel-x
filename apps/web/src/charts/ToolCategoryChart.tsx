import ReactECharts from 'echarts-for-react'
import { toolGroups, toolText } from '../data/catalog'
import { toolCategoryCounts } from '../services/adapters'
import type { ToolDefinition } from '../types'

const palette = ['#2563eb', '#16a34a', '#475569', '#d97706', '#dc2626', '#0f766e']

export function ToolCategoryChart({ tools, height = 220 }: { tools: ToolDefinition[]; height?: number }) {
  const data = toolCategoryCounts(toolGroups, tools, toolText)
  return (
    <ReactECharts
      style={{ height, width: '100%' }}
      option={{
        animation: false,
        grid: { left: 28, right: 12, top: 18, bottom: 46 },
        tooltip: {
          trigger: 'axis',
          formatter: (items: Array<{ name: string; value: number }>) => `${items[0].name}<br/>工具数量：${items[0].value}<br/>数据来源：/api/tools`
        },
        xAxis: {
          type: 'category',
          data: data.map((item) => item.group),
          axisLabel: { color: '#667085', interval: 0, rotate: 18, fontSize: 11 },
          axisLine: { lineStyle: { color: '#d8e2ef' } }
        },
        yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#667085' }, splitLine: { lineStyle: { color: '#eef3f8' } } },
        series: [
          {
            type: 'bar',
            data: data.map((item, index) => ({ value: item.count, itemStyle: { color: palette[index % palette.length] } })),
            barWidth: 24,
            label: { show: true, position: 'top', color: '#101828', fontWeight: 700 }
          }
        ]
      }}
    />
  )
}
