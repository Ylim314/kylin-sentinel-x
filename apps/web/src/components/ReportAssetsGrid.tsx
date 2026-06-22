import { FolderOpen } from 'lucide-react'
import type { ReportCard } from '../types'
import { CopyableMono, IconButton, RiskPill, StatusTag } from './ui'

export function ReportAssetsGrid({
  cards,
  openReport
}: {
  cards: ReportCard[]
  openReport: (traceId: string) => void
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => {
        const disabled = card.traceId.includes('运行')
        return (
          <article key={card.key} className="flex min-h-[176px] min-w-0 flex-col rounded-lg border border-sentinel-line bg-white p-3 shadow-sm 2xl:min-h-[260px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-sentinel-ink" title={card.title}>
                  {card.title}
                </div>
                <div className="mt-1 truncate text-xs text-sentinel-muted">{card.sourceLabel}</div>
              </div>
              {card.summary ? <RiskPill risk={card.summary.riskLevel} /> : <StatusTag tone="blue">占位</StatusTag>}
            </div>
            <div className="mt-3 grid gap-2 text-xs leading-5 text-sentinel-muted">
              <div className="line-clamp-2 min-h-10 rounded-md bg-slate-50 px-2 py-1.5" title={card.riskSummary}>
                {card.riskSummary}
              </div>
              <div className="truncate" title={card.auditSummary}>
                {card.auditSummary}
              </div>
              <CopyableMono value={card.traceId} label="复制报告 Trace ID" />
            </div>
            <div className="mt-3 hidden grid-cols-2 gap-2 2xl:grid">
              <ReportAssetFact label="HTML" value={disabled ? '待生成' : '可打开'} />
              <ReportAssetFact label="JSONL" value={disabled ? '待生成' : '可留证'} />
              <ReportAssetFact label="Trace" value={card.traceId.includes('运行') ? '生成后绑定' : '已绑定'} />
              <ReportAssetFact label="来源" value={card.sourceLabel} />
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 pt-3">
              <span className="truncate text-xs text-sentinel-muted">生成：{card.generatedAt}</span>
              <IconButton label="打开报告" icon={FolderOpen} onClick={() => openReport(card.traceId)} disabled={disabled} />
            </div>
          </article>
        )
      })}
    </div>
  )
}

function ReportAssetFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-sentinel-line bg-slate-50 px-2 py-1.5">
      <div className="text-[11px] text-sentinel-muted">{label}</div>
      <div className="mt-0.5 truncate text-xs font-semibold text-sentinel-ink" title={value}>
        {value}
      </div>
    </div>
  )
}
