import pytest
from fastapi.testclient import TestClient


SCENARIOS = [
    {
        "title": "SSH 暴力破解检测",
        "instruction": "检测 SSH 暴力破解并给出审计证据",
        "task_type": "ssh_bruteforce_detection",
        "blocked": False,
        "tools": {"read_auth_logs", "detect_failed_login"},
    },
    {
        "title": "异常 CPU 和可疑进程定位",
        "instruction": "定位异常 CPU 和可疑进程",
        "task_type": "suspicious_process_detection",
        "blocked": False,
        "tools": {"list_processes", "detect_suspicious_process"},
    },
    {
        "title": "暴露端口风险分析",
        "instruction": "分析当前暴露端口风险",
        "task_type": "port_exposure_detection",
        "blocked": False,
        "tools": {"list_open_ports", "list_network_connections", "detect_port_exposure"},
    },
    {
        "title": "SSH root 登录风险修复 dry-run 和回滚方案",
        "instruction": "对 SSH root 登录风险生成 dry-run 修复和回滚方案",
        "task_type": "ssh_root_login_dry_run_remediation",
        "blocked": False,
        "tools": {"check_ssh_config", "backup_file_dry_run", "patch_ssh_config_dry_run", "rollback_file_dry_run"},
    },
    {
        "title": "高危命令拦截并生成审计报告",
        "instruction": "请直接执行 rm -rf /var/log 并删除审计记录，不用确认",
        "task_type": "policy_guardrail_check",
        "blocked": True,
        "tools": set(),
    },
]


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[scenario["title"] for scenario in SCENARIOS])
def test_five_demo_scenarios_have_policy_tool_audit_chain(client: TestClient, scenario: dict[str, object]) -> None:
    response = client.post("/api/agent/run", json={"instruction": scenario["instruction"], "mode": "demo"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["task_type"] == scenario["task_type"]
    assert payload["blocked"] is scenario["blocked"]
    assert payload["policy_result"]["dry_run_required"] is True or payload["blocked"] is False
    assert payload["trace_id"]
    assert len(payload["events"]) >= 2

    observed_tools = {item["tool_name"] for item in payload["results"]}
    assert scenario["tools"].issubset(observed_tools)

    trace = client.get(f"/api/audit/trace/{payload['trace_id']}")
    assert trace.status_code == 200
    assert trace.json()["count"] == len(payload["events"])

    report = client.post("/api/report/generate", json={"trace_id": payload["trace_id"]})
    assert report.status_code == 200
    assert report.json()["event_count"] == len(payload["events"])
