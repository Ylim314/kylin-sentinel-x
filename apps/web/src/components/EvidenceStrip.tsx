import { evidenceStripItems } from '../services/presentation'
import type { ModelStatus } from '../types'
import { StatusPill } from './StatusPill'

export function EvidenceStrip({ modelStatus }: { modelStatus: ModelStatus }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {evidenceStripItems(modelStatus)
        .slice(0, 5)
        .map((item) => (
          <StatusPill key={item.label} tone={item.tone} title={item.detail}>
            {item.label}
          </StatusPill>
        ))}
    </div>
  )
}
