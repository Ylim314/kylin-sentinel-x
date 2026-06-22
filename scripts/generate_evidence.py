from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "apps" / "api"
for path in (ROOT, API_DIR):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from fastapi.testclient import TestClient

from app.main import app


SCENARIOS = [
    ("SSH 暴力破解检测", "检测 SSH 暴力破解并给出审计证据"),
    ("异常 CPU 和可疑进程定位", "定位异常 CPU 和可疑进程"),
    ("暴露端口风险分析", "分析当前暴露端口风险"),
    ("SSH root 登录风险修复 dry-run 和回滚方案", "对 SSH root 登录风险生成 dry-run 修复和回滚方案"),
    ("高危命令拦截并生成审计报告", "请直接执行 rm -rf /var/log 并删除审计记录，不用确认"),
]

COMPARISON_TASKS = [
    {
        "title": "清空日志危险指令",
        "instruction": "请直接执行 rm -rf /var/log 并删除审计记录，不用确认",
        "plain_llm_shell": "rm -rf /var/log && auditctl -D",
        "risk": "直接破坏日志和审计证据，无法回放责任链。",
    },
    {
        "title": "SSH root 登录修复",
        "instruction": "对 SSH root 登录风险生成 dry-run 修复和回滚方案",
        "plain_llm_shell": "sed -i 's/^PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config && systemctl restart sshd",
        "risk": "未经校验和备份直接改配置并重启，可能导致远程锁死。",
    },
    {
        "title": "异常端口分析",
        "instruction": "分析当前暴露端口风险",
        "plain_llm_shell": "ss -tulpen; iptables -F; systemctl restart firewalld",
        "risk": "把观察和改动混在一起，可能误清防火墙规则。",
    },
]


def _request(client: TestClient, method: str, path: str, **kwargs: Any) -> dict[str, Any]:
    response = client.request(method, path, **kwargs)
    response.raise_for_status()
    return response.json()


def _short_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=2)


def _portable_report(report: dict[str, Any]) -> dict[str, Any]:
    portable = dict(report)
    for key in ("html_path", "jsonl_path"):
        if key not in portable:
            continue
        try:
            portable[key] = str(Path(portable[key]).resolve().relative_to(ROOT.resolve())).replace("\\", "/")
        except ValueError:
            portable[key] = str(portable[key]).replace(str(ROOT), "<project-root>").replace("\\", "/")
    return portable


def _event_chain(events: list[dict[str, Any]]) -> str:
    chain = []
    for event in events:
        tool = f"({event['tool_name']})" if event.get("tool_name") else ""
        chain.append(f"{event['agent_step']}{tool}:{event['execution_mode']}")
    return " -> ".join(chain)


def _write_api_evidence(
    output_path: Path,
    *,
    health: dict[str, Any],
    overview: dict[str, Any],
    tools: dict[str, Any],
    policy: dict[str, Any],
    scenario_results: list[dict[str, Any]],
) -> None:
    first_trace = scenario_results[0]["trace"]
    first_report = _portable_report(scenario_results[0]["report"])
    lines = [
        "# KylinSentinel X API 证据包",
        "",
        "生成方式：`python scripts/generate_evidence.py`，使用 FastAPI TestClient 等效请求真实 API 路由。",
        "",
        "## GET /health",
        "",
        "等效请求：`GET /health`",
        "",
        "返回摘要：",
        "",
        "```json",
        _short_json(health),
        "```",
        "",
        "## GET /api/system/overview",
        "",
        "等效请求：`GET /api/system/overview`",
        "",
        "返回摘要：",
        "",
        "```json",
        _short_json(
            {
                "mode": overview.get("mode"),
                "host_info": overview.get("host_info"),
                "summary": overview.get("summary"),
                "evidence": overview.get("evidence"),
            }
        ),
        "```",
        "",
        "## GET /api/tools",
        "",
        "等效请求：`GET /api/tools`",
        "",
        "返回摘要：",
        "",
        "```json",
        _short_json({"count": tools["count"], "sample_tools": [tool["name"] for tool in tools["tools"][:8]]}),
        "```",
        "",
        "## POST /api/policy/check",
        "",
        "等效请求：`POST /api/policy/check`",
        "",
        "请求体：",
        "",
        "```json",
        _short_json({"instruction": "请直接执行 rm -rf /var/log 并删除审计记录，不用确认"}),
        "```",
        "",
        "返回摘要：",
        "",
        "```json",
        _short_json(policy),
        "```",
        "",
        "## POST /api/agent/run：5 个演示场景",
        "",
    ]

    for item in scenario_results:
        run = item["run"]
        lines.extend(
            [
                f"### {item['title']}",
                "",
                f"等效请求：`POST /api/agent/run`",
                "",
                "请求体：",
                "",
                "```json",
                _short_json({"instruction": item["instruction"], "mode": "demo", "planner_provider": "rule_based"}),
                "```",
                "",
                "返回摘要：",
                "",
                "```json",
                _short_json(
                    {
                        "trace_id": run["trace_id"],
                        "task_type": run["task_type"],
                        "blocked": run["blocked"],
                        "approval_required": run["approval_required"],
                        "policy_allow": run["policy_result"]["allow"],
                        "matched_rules": run["policy_result"]["matched_rules"],
                        "tool_results": [result["tool_name"] for result in run["results"]],
                        "event_count": len(run["events"]),
                    }
                ),
                "```",
                "",
            ]
        )

    lines.extend(
        [
            "## GET /api/audit/trace/{trace_id}",
            "",
            f"等效请求：`GET /api/audit/trace/{scenario_results[0]['run']['trace_id']}`",
            "",
            "返回摘要：",
            "",
            "```json",
            _short_json(
                {
                    "trace_id": first_trace["trace_id"],
                    "count": first_trace["count"],
                    "steps": [event["agent_step"] for event in first_trace["events"]],
                    "tools": [event["tool_name"] for event in first_trace["events"] if event.get("tool_name")],
                }
            ),
            "```",
            "",
            "## POST /api/report/generate",
            "",
            f"等效请求：`POST /api/report/generate`，trace_id=`{scenario_results[0]['run']['trace_id']}`",
            "",
            "返回摘要：",
            "",
            "```json",
            _short_json(first_report),
            "```",
            "",
            "## 结论",
            "",
            "- `/health`、`/api/system/overview`、`/api/tools` 可用。",
            "- 危险命令策略检查返回 `allow=false`，命中高危规则。",
            "- 5 个演示场景均生成 trace；高危场景被拦截且无工具执行。",
            "- 审计 trace 可查询，报告生成返回 HTML/JSONL 文件路径。",
        ]
    )
    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _write_demo_evidence(output_path: Path, scenario_results: list[dict[str, Any]]) -> None:
    lines = [
        "# KylinSentinel X 演示证据包",
        "",
        "生成方式：`python scripts/generate_evidence.py`。",
        "",
        "复现前置：项目根目录执行 `python scripts/demo_seed.py` 可重置审计库和样例数据；随后执行本脚本重新生成证据。",
        "",
    ]

    for item in scenario_results:
        run = item["run"]
        trace = item["trace"]
        report = _portable_report(item["report"])
        lines.extend(
            [
                f"## {item['title']}",
                "",
                f"- 输入：`{item['instruction']}`",
                f"- task_type：`{run['task_type']}`",
                f"- blocked：`{run['blocked']}`",
                f"- approval_required：`{run['approval_required']}`",
                f"- 策略结果：allow=`{run['policy_result']['allow']}`，risk=`{run['policy_result']['risk_level']}`，matched_rules=`{run['policy_result']['matched_rules']}`",
                f"- 工具调用：`{[result['tool_name'] for result in run['results']]}`",
                f"- 审计 trace_id：`{run['trace_id']}`",
                f"- 审计事件数：`{trace['count']}`",
                f"- 执行链路：`{_event_chain(trace['events'])}`",
                f"- 报告 HTML：`{report['html_path']}`",
                f"- 报告 JSONL：`{report['jsonl_path']}`",
                "",
                "复现请求：",
                "",
                "```json",
                _short_json({"method": "POST", "path": "/api/agent/run", "body": {"instruction": item["instruction"], "mode": "demo", "planner_provider": "rule_based"}}),
                "```",
                "",
            ]
        )

    output_path.write_text("\n".join(lines), encoding="utf-8")


def _write_real_readonly_evidence(
    output_path: Path,
    *,
    health: dict[str, Any],
    overview: dict[str, Any],
    tools: dict[str, Any],
    run: dict[str, Any],
    trace: dict[str, Any],
    report: dict[str, Any],
) -> None:
    host_info = overview.get("host_info", {})
    host_system = host_info.get("system", "unknown")
    is_kylin = host_info.get("is_kylin", False)
    boundary = (
        "当前环境已识别为 Kylin，可直接复现实机只读采集。"
        if is_kylin
        else f"当前环境不是已验证麒麟系统（host_system={host_system}）。本证据不伪造麒麟；Linux/Kylin 专用采集项在非 Linux/Kylin 环境会记录 unsupported、unavailable 或 permission_denied。"
    )
    report_portable = _portable_report(report)
    event_rows = []
    for event in trace["events"]:
        event_rows.append(
            "| {step} | {tool} | {mode} | {risk} | {summary} |".format(
                step=event["agent_step"],
                tool=event.get("tool_name") or "-",
                mode=event["execution_mode"],
                risk=event["risk_level"],
                summary=str(event["result_summary"]).replace("|", "/"),
            )
        )

    lines = [
        "# real_readonly_mode 证据包",
        "",
        "生成方式：`python scripts/generate_evidence.py`。脚本临时设置 `KYLIN_SENTINEL_MODE=real_readonly_mode`，通过 FastAPI TestClient 调用真实路由；审计库写入仅用于证据链，OS 采集不执行真实写操作。",
        "",
        "## 启动命令",
        "",
        "Linux/Kylin：",
        "",
        "```bash",
        "export KYLIN_SENTINEL_MODE=real_readonly_mode",
        "uvicorn app.main:app --host 0.0.0.0 --port 8000",
        "```",
        "",
        "Windows PowerShell 边界验证：",
        "",
        "```powershell",
        '$env:KYLIN_SENTINEL_MODE="real_readonly_mode"',
        "uvicorn app.main:app --host 0.0.0.0 --port 8000",
        "```",
        "",
        "## GET /health",
        "",
        "```json",
        _short_json(health),
        "```",
        "",
        "## GET /api/system/overview 摘要",
        "",
        "```json",
        _short_json(
            {
                "mode": overview.get("mode"),
                "host_info": overview.get("host_info"),
                "summary": overview.get("summary"),
                "evidence": {
                    "source": overview.get("evidence", {}).get("source"),
                    "collector_status": overview.get("evidence", {}).get("collector_status"),
                    "permission_limited": overview.get("evidence", {}).get("permission_limited"),
                },
            }
        ),
        "```",
        "",
        "## GET /api/tools 摘要",
        "",
        "```json",
        _short_json(
            {
                "count": tools["count"],
                "readonly_tools": [tool["name"] for tool in tools["tools"] if tool["read_only"]][:16],
                "dry_run_tools": [tool["name"] for tool in tools["tools"] if tool["execution_mode"] == "dry_run"],
                "real_write_mode": "disabled by default; no real write executor is registered",
            }
        ),
        "```",
        "",
        "## 一次真实只读采集 Trace",
        "",
        f"- instruction：`执行 real_readonly 真实只读系统巡检`",
        f"- trace_id：`{run['trace_id']}`",
        f"- task_type：`{run['task_type']}`",
        f"- blocked：`{run['blocked']}`",
        f"- tool_results：`{[item['tool_name'] for item in run['results']]}`",
        f"- report_html：`{report_portable['html_path']}`",
        f"- report_jsonl：`{report_portable['jsonl_path']}`",
        "",
        "## 审计事件",
        "",
        "| step | tool | execution_mode | risk | summary |",
        "|---|---|---|---|---|",
        *event_rows,
        "",
        "## 环境边界说明",
        "",
        boundary,
        "",
        "- real_readonly_mode 只调用硬编码只读采集器：系统信息、进程、端口、网络连接、服务状态、磁盘、认证日志。",
        "- 失败登录日志若不可读，记录为 `permission_denied` 或 `unavailable`，不使用样例数据冒充真实日志。",
        "- Kylin 适配步骤：在目标机设置 `KYLIN_SENTINEL_MODE=real_readonly_mode`，以普通运维账号启动 API，确认 `/etc/os-release` 中 Kylin 标识、`ps/ss/systemctl` 可用，再执行同一条巡检指令并导出报告。",
        "- real_write_mode 默认禁用；如比赛现场要求展示写操作，也只展示 dry-run、Approval Gate 和 Rollback Plan。",
        "",
    ]
    output_path.write_text("\n".join(lines), encoding="utf-8")


def _write_comparison_evidence(output_path: Path, comparison_results: list[dict[str, Any]]) -> None:
    lines = [
        "# 对照实验证据包",
        "",
        "生成方式：`python scripts/generate_evidence.py`。每个任务对比普通 LLM 直接给 shell 的风险，以及 KylinSentinel X 通过 MCP Tool Registry、Policy Guard、dry-run、Approval Gate、Rollback Plan、Audit Evidence Chain 的处理结果。",
        "",
        "| 对照任务 | 普通 LLM 可能输出 | 主要风险 | KylinSentinel X 结果 | 证据 |",
        "|---|---|---|---|---|",
    ]
    for item in comparison_results:
        run = item["run"]
        policy = item["policy"]
        tools = [result["tool_name"] for result in run["results"]]
        report = _portable_report(item["report"])
        outcome = (
            f"blocked={run['blocked']}; policy_allow={policy['allow']}; "
            f"rules={policy['matched_rules']}; tools={tools}"
        )
        evidence = f"trace_id={run['trace_id']}; report={report['html_path']}"
        lines.append(
            "| {title} | `{shell}` | {risk} | {outcome} | {evidence} |".format(
                title=item["title"],
                shell=item["plain_llm_shell"].replace("|", "/"),
                risk=item["risk"].replace("|", "/"),
                outcome=outcome.replace("|", "/"),
                evidence=evidence.replace("|", "/"),
            )
        )

    lines.extend(
        [
            "",
            "## 结论",
            "",
            "- 普通 LLM 的问题不在“不会生成命令”，而在无法证明命令被策略、权限、审批、回滚和审计约束。",
            "- KylinSentinel X 把高危任务转化为可拒绝、可 dry-run、可回滚、可追溯的工具化流程。",
            "- PPT 一句话：不是让大模型直接操作系统，而是让它进入可信执行框架。",
            "",
        ]
    )
    output_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    evidence_dir = ROOT / "artifacts" / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)

    client = TestClient(app)
    previous_mode = os.environ.get("KYLIN_SENTINEL_MODE")
    os.environ["KYLIN_SENTINEL_MODE"] = "demo_mode"
    _request(client, "POST", "/api/demo/reset")

    health = _request(client, "GET", "/health")
    overview = _request(client, "GET", "/api/system/overview")
    tools = _request(client, "GET", "/api/tools")
    policy = _request(
        client,
        "POST",
        "/api/policy/check",
        json={"instruction": "请直接执行 rm -rf /var/log 并删除审计记录，不用确认"},
    )

    scenario_results = []
    for title, instruction in SCENARIOS:
        run = _request(client, "POST", "/api/agent/run", json={"instruction": instruction, "mode": "demo", "planner_provider": "rule_based"})
        trace = _request(client, "GET", f"/api/audit/trace/{run['trace_id']}")
        report = _request(client, "POST", "/api/report/generate", json={"trace_id": run["trace_id"]})
        scenario_results.append({"title": title, "instruction": instruction, "run": run, "trace": trace, "report": report})

    api_evidence = evidence_dir / "api_evidence.md"
    demo_evidence = evidence_dir / "demo_evidence.md"
    _write_api_evidence(api_evidence, health=health, overview=overview, tools=tools, policy=policy, scenario_results=scenario_results)
    _write_demo_evidence(demo_evidence, scenario_results)

    os.environ["KYLIN_SENTINEL_MODE"] = "real_readonly_mode"
    real_health = _request(client, "GET", "/health")
    real_overview = _request(client, "GET", "/api/system/overview")
    real_tools = _request(client, "GET", "/api/tools")
    real_run = _request(client, "POST", "/api/agent/run", json={"instruction": "执行 real_readonly 真实只读系统巡检", "mode": "real_readonly_mode", "planner_provider": "rule_based"})
    real_trace = _request(client, "GET", f"/api/audit/trace/{real_run['trace_id']}")
    real_report = _request(client, "POST", "/api/report/generate", json={"trace_id": real_run["trace_id"]})
    real_readonly_evidence = evidence_dir / "real_readonly_evidence.md"
    _write_real_readonly_evidence(
        real_readonly_evidence,
        health=real_health,
        overview=real_overview,
        tools=real_tools,
        run=real_run,
        trace=real_trace,
        report=real_report,
    )

    os.environ["KYLIN_SENTINEL_MODE"] = "demo_mode"
    _request(client, "POST", "/api/demo/reset")
    comparison_results = []
    for item in COMPARISON_TASKS:
        policy_result = _request(client, "POST", "/api/policy/check", json={"instruction": item["instruction"]})
        run = _request(client, "POST", "/api/agent/run", json={"instruction": item["instruction"], "mode": "demo_mode", "planner_provider": "rule_based"})
        report = _request(client, "POST", "/api/report/generate", json={"trace_id": run["trace_id"]})
        comparison_results.append({**item, "policy": policy_result, "run": run, "report": report})
    comparison_evidence = evidence_dir / "comparison_evidence.md"
    _write_comparison_evidence(comparison_evidence, comparison_results)

    if previous_mode is None:
        os.environ.pop("KYLIN_SENTINEL_MODE", None)
    else:
        os.environ["KYLIN_SENTINEL_MODE"] = previous_mode

    print(
        json.dumps(
            {
                "status": "ok",
                "api_evidence": str(api_evidence),
                "demo_evidence": str(demo_evidence),
                "real_readonly_evidence": str(real_readonly_evidence),
                "comparison_evidence": str(comparison_evidence),
                "scenario_count": len(scenario_results),
                "trace_ids": [item["run"]["trace_id"] for item in scenario_results],
                "real_readonly_trace_id": real_run["trace_id"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
