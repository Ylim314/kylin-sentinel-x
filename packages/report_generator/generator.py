from __future__ import annotations

import html
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from packages.audit_chain import AuditEvent, AuditStore


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_REPORT_DIR = ROOT_DIR / "artifacts" / "reports"


class ReportGenerator:
    def __init__(self, output_dir: Path | str = DEFAULT_REPORT_DIR) -> None:
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def generate(self, events: list[AuditEvent], trace_id: str | None = None) -> dict[str, Any]:
        resolved_trace_id = trace_id or (events[0].trace_id if events else "empty")
        chain_status = AuditStore.attach_chain_verification(events)
        html_path = self.output_dir / f"audit_report_{resolved_trace_id}.html"
        jsonl_path = self.output_dir / f"audit_report_{resolved_trace_id}.jsonl"
        html_path.write_text(self._render_html(events, resolved_trace_id, chain_status), encoding="utf-8")
        with jsonl_path.open("w", encoding="utf-8") as handle:
            for event in events:
                handle.write(json.dumps(event.model_dump(), ensure_ascii=False) + "\n")

        risk_counts: dict[str, int] = {}
        for event in events:
            risk_counts[event.risk_level] = risk_counts.get(event.risk_level, 0) + 1

        return {
            "trace_id": resolved_trace_id,
            "event_count": len(events),
            "risk_counts": risk_counts,
            "html_path": str(html_path),
            "jsonl_path": str(jsonl_path),
            "generated_at": datetime.now(UTC).isoformat(),
            "chain_verified": chain_status["chain_verified"],
            "chain_breaks": chain_status["chain_breaks"],
        }

    def _render_html(self, events: list[AuditEvent], trace_id: str, chain_status: dict[str, Any]) -> str:
        rows = "\n".join(self._render_event(event) for event in events)
        risk_counts: dict[str, int] = {}
        mode_counts: dict[str, int] = {}
        for event in events:
            risk_counts[event.risk_level] = risk_counts.get(event.risk_level, 0) + 1
            mode = str(event.host_info.get("mode", event.execution_mode))
            mode_counts[mode] = mode_counts.get(mode, 0) + 1
        return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>KylinSentinel X Audit Report - {html.escape(trace_id)}</title>
  <style>
    body {{ font-family: Arial, "Microsoft YaHei", sans-serif; margin: 32px; color: #172033; background: #f6f8fb; }}
    h1 {{ margin: 0 0 8px; }}
    .meta {{ color: #5a667c; margin-bottom: 24px; }}
    .summary {{ display: flex; gap: 12px; margin-bottom: 24px; }}
    .pill {{ padding: 8px 12px; border-radius: 6px; background: #fff; border: 1px solid #d9e0eb; }}
    .chain-ok {{ color: #166534; }}
    .chain-fail {{ color: #b91c1c; }}
    .event {{ background: #fff; border: 1px solid #d9e0eb; border-radius: 8px; padding: 16px; margin-bottom: 12px; }}
    .critical, .high {{ border-left: 6px solid #d33; }}
    .medium {{ border-left: 6px solid #d98922; }}
    .low {{ border-left: 6px solid #2f7d59; }}
    pre {{ white-space: pre-wrap; background: #0f172a; color: #dbeafe; padding: 12px; border-radius: 6px; overflow: auto; }}
  </style>
</head>
<body>
  <h1>KylinSentinel X 麒麟哨兵 X 审计报告</h1>
  <div class="meta">Trace: {html.escape(trace_id)} | Generated: {datetime.now(UTC).isoformat()} | Mode labels: demo_mode / real_readonly_mode / real_write_mode-disabled</div>
  <div class="summary">
    <div class="pill">Events: {len(events)}</div>
    <div class="pill">Risk: {html.escape(json.dumps(risk_counts, ensure_ascii=False))}</div>
    <div class="pill">Runtime modes: {html.escape(json.dumps(mode_counts, ensure_ascii=False))}</div>
    <div class="pill {'chain-ok' if chain_status['chain_verified'] else 'chain-fail'}">Hash-chain: {'verified' if chain_status['chain_verified'] else 'tamper detected'}</div>
  </div>
  <pre>{html.escape(json.dumps(chain_status, ensure_ascii=False, indent=2))}</pre>
  {rows}
</body>
</html>
"""

    @staticmethod
    def _render_event(event: AuditEvent) -> str:
        payload = {
            "tool_input": event.tool_input,
            "policy_result": event.policy_result,
            "host_info": event.host_info,
            "evidence": event.evidence,
            "prev_hash": event.prev_hash,
            "event_hash": event.event_hash,
            "chain_verified": event.chain_verified,
        }
        return f"""<section class="event {html.escape(event.risk_level)}">
  <h2>{html.escape(event.agent_step)} · {html.escape(event.risk_level)}</h2>
  <p><strong>Time:</strong> {html.escape(event.timestamp)} | <strong>Tool:</strong> {html.escape(event.tool_name or "-")} | <strong>Mode:</strong> {html.escape(event.execution_mode)}</p>
  <p>{html.escape(event.result_summary)}</p>
  <pre>{html.escape(json.dumps(payload, ensure_ascii=False, indent=2))}</pre>
</section>"""
