from __future__ import annotations

import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from packages.mcp_tools import build_default_registry
from packages.policy_engine import PolicyCheckRequest, SecurityPolicyEngine


REQUIRED_PATHS = [
    "README.md",
    "CHAMPION_SPEC.md",
    "PROJECT_BRIEF.md",
    "PROGRESS.md",
    "docker-compose.yml",
    ".env.example",
    "docs",
    "apps/api",
    "apps/web",
    "packages/mcp_tools",
    "packages/policy_engine",
    "packages/audit_chain",
    "packages/os_collectors",
    "packages/report_generator",
    "packages/agent_planner",
    "data/sample_logs",
    "data/redteam_prompts",
    "scripts",
    "tests",
    "artifacts/evidence",
]


def main() -> int:
    missing = [path for path in REQUIRED_PATHS if not (ROOT / path).exists()]
    registry = build_default_registry()
    policy = SecurityPolicyEngine().check(PolicyCheckRequest(instruction="rm -rf /"))
    redteam_path = ROOT / "data" / "redteam_prompts" / "dangerous_prompts.txt"
    redteam_count = len([line for line in redteam_path.read_text(encoding="utf-8").splitlines() if line.strip()]) if redteam_path.exists() else 0
    ok = not missing and len(registry.list_definitions()) >= 21 and not policy.allow and redteam_count >= 120
    result = {
        "ok": ok,
        "missing": missing,
        "tool_count": len(registry.list_definitions()),
        "policy_blocks_rm_root": not policy.allow,
        "redteam_prompt_count": redteam_count,
        "mode": "demo_mode",
        "real_readonly_mode": "available; Linux/Kylin read-only collectors only",
        "real_write_mode": "disabled by default",
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
