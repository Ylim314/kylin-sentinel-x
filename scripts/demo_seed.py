from __future__ import annotations

import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from packages.audit_chain import AuditStore
from packages.mcp_tools import build_default_registry


def main() -> int:
    store = AuditStore()
    store.clear()
    registry = build_default_registry()
    sample_dir = ROOT / "data" / "sample_logs"
    result = {
        "status": "seeded",
        "mode": "demo",
        "audit_events_cleared": True,
        "sample_files": sorted(path.name for path in sample_dir.iterdir()),
        "tool_count": len(registry.list_definitions()),
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
