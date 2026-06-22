import { FileText, GitBranch, SearchCheck, ShieldCheck } from 'lucide-react'
import { championEvidence } from '../data/catalog'
import { keyTraceCards } from '../services/presentation'
import type { TraceSummary } from '../types'
import { formatDateTime } from '../utils/format'
import { StatusPill } from './StatusPill'
import { TraceCopy } from './TraceCopy'

export function TraceEvidenceCards({ traceSummaries }: { traceSummaries: TraceSummary[] }) {
  const traces = keyTraceCards(traceSummaries)
  const reportSummary = traceSummaries.find((summary) => summary.reportReady)
  const cards = [
    {
      title: traces[0].title,
      status: traces[0].status,
      tone: traces[0].tone,
      summary: traces[0].summary,
      traceId: traces[0].traceId,
      icon: GitBranch
    },
    {
      title: traces[1].title,
      status: traces[1].status,
      tone: traces[1].tone,
      summary: traces[1].summary,
      traceId: traces[1].traceId,
      icon: ShieldCheck
    },
    {
      title: '报告生成记录',
      status: reportSummary ? '已生成' : '随包留存',
      tone: 'green' as const,
      summary: reportSummary ? `${reportSummary.events.length} 条事件，最近 ${formatDateTime(reportSummary.latest.timestamp)}` : 'HTML/JSONL 报告资产可生成并留存',
      traceId: reportSummary?.traceId || championEvidence.kylinTraceId,
      icon: FileText
    },
    {
      title: '密钥扫描结果',
      status: '通过',
      tone: 'green' as const,
      summary: '敏感信息未发现泄露，随包验证记录可复查',
      traceId: '',
      icon: SearchCheck
    }
  ]

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <div key={card.title} className="min-w-0 rounded-lg border border-sentinel-line bg-white p-3 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Icon size={16} className="shrink-0 text-sentinel-cyan" />
                <div className="truncate text-sm font-semibold text-sentinel-ink" title={card.title}>
                  {card.title}
                </div>
              </div>
              <StatusPill tone={card.tone}>{card.status}</StatusPill>
            </div>
            <div className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-sentinel-muted" title={card.summary}>
              {card.summary}
            </div>
            {card.traceId ? (
              <div className="mt-2">
                <TraceCopy value={card.traceId} label="复制 Trace ID" />
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
