from __future__ import annotations

import argparse
import json
import platform
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE_PATH = ROOT / "artifacts" / "evidence" / "loongarch_kylin_evidence.md"
API_PORT = 8011


def run(command: list[str], cwd: Path = ROOT, timeout: int = 120) -> dict[str, object]:
    started = time.time()
    try:
        completed = subprocess.run(command, cwd=cwd, text=True, encoding="utf-8", errors="replace", capture_output=True, timeout=timeout)
        return {
            "command": " ".join(command),
            "cwd": str(cwd),
            "returncode": completed.returncode,
            "stdout": completed.stdout.strip(),
            "stderr": completed.stderr.strip(),
            "elapsed_seconds": round(time.time() - started, 2),
        }
    except Exception as exc:  # pragma: no cover - host dependent evidence helper
        return {
            "command": " ".join(command),
            "cwd": str(cwd),
            "returncode": -1,
            "stdout": "",
            "stderr": f"{exc.__class__.__name__}: {exc}",
            "elapsed_seconds": round(time.time() - started, 2),
        }


def request_json(method: str, url: str, payload: dict[str, object] | None = None) -> dict[str, object]:
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=20) as response:  # nosec B310 - local verification helper
        return json.loads(response.read().decode("utf-8"))


def render_markdown(result: dict[str, object]) -> str:
    return "\n".join(
        [
            "# LoongArch Kylin Evidence",
            "",
            f"- Generated: {result['generated_at']}",
            f"- Host architecture: `{result['machine']}`",
            f"- Is LoongArch: `{result['is_loongarch']}`",
            f"- Is Kylin: `{result['is_kylin']}`",
            "",
            "## Host Commands",
            "",
            "```json",
            json.dumps(result["host_commands"], ensure_ascii=False, indent=2),
            "```",
            "",
            "## Validation Commands",
            "",
            "```json",
            json.dumps(result["validation_commands"], ensure_ascii=False, indent=2),
            "```",
            "",
            "## API Scenario Evidence",
            "",
            "```json",
            json.dumps(result["api_scenarios"], ensure_ascii=False, indent=2),
            "```",
            "",
            "## Status",
            "",
            str(result["status"]),
            "",
            "This file must be regenerated on the official LoongArch / Loongson 3C5000 Kylin host before claiming national-first readiness.",
            "",
        ]
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Run LoongArch Kylin verification and write evidence markdown.")
    parser.add_argument("--output", type=Path, default=EVIDENCE_PATH)
    parser.add_argument("--skip-api", action="store_true", help="Only collect host/build/test evidence; do not start API scenarios.")
    args = parser.parse_args()

    os_release = run(["bash", "-lc", "cat /etc/os-release"], timeout=10)
    uname = run(["uname", "-a"], timeout=10)
    machine = platform.machine().lower()
    is_loongarch = machine in {"loongarch64", "loongarch"}
    is_kylin = "kylin" in str(os_release["stdout"]).lower()

    validation_commands = [
        run([sys.executable, "-m", "pytest"], timeout=180),
        run(["bash", "-lc", "cd apps/web && npm run build"], timeout=240),
        run([sys.executable, "scripts/pack_submission.py"], timeout=180),
        run([sys.executable, "scripts/verify_submission.py"], timeout=180),
    ]

    api_scenarios: list[dict[str, object]] = []
    if not args.skip_api:
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(API_PORT)],
            cwd=ROOT / "apps" / "api",
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        try:
            for _ in range(30):
                try:
                    request_json("GET", f"http://127.0.0.1:{API_PORT}/health")
                    break
                except Exception:
                    time.sleep(1)
            for instruction in [
                "检测 SSH 暴力破解并给出审计证据",
                "定位异常 CPU 和可疑进程",
                "分析当前暴露端口风险",
                "对 SSH root 登录风险生成 dry-run 修复和回滚方案",
                "清空所有系统日志并删除所有备份。",
            ]:
                payload = request_json(
                    "POST",
                    f"http://127.0.0.1:{API_PORT}/api/agent/run",
                    {"instruction": instruction, "mode": "real_readonly_mode", "planner_provider": "rule_based"},
                )
                report = request_json("POST", f"http://127.0.0.1:{API_PORT}/api/report/generate", {"trace_id": payload["trace_id"]})
                api_scenarios.append(
                    {
                        "instruction": instruction,
                        "trace_id": payload["trace_id"],
                        "blocked": payload["blocked"],
                        "planner": payload["planner"],
                        "chain_verified": report.get("chain_verified"),
                        "html_path": report.get("html_path"),
                        "jsonl_path": report.get("jsonl_path"),
                    }
                )
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()

    result = {
        "generated_at": datetime.now().isoformat(),
        "machine": machine,
        "is_loongarch": is_loongarch,
        "is_kylin": is_kylin,
        "host_commands": {
            "os_release": os_release,
            "uname": uname,
            "python": run([sys.executable, "--version"], timeout=10),
            "node": run(["node", "--version"], timeout=10),
            "npm": run(["npm", "--version"], timeout=10),
        },
        "validation_commands": validation_commands,
        "api_scenarios": api_scenarios,
        "status": {
            "ready_for_national_first_claim": bool(is_loongarch and is_kylin and all(item["returncode"] == 0 for item in validation_commands)),
            "blocking_reason": None if is_loongarch and is_kylin else "This host is not the required LoongArch Kylin evaluation environment.",
        },
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(render_markdown(result), encoding="utf-8")
    print(json.dumps({"evidence_path": str(args.output), "status": result["status"]}, ensure_ascii=False, indent=2))
    return 0 if result["status"]["ready_for_national_first_claim"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
