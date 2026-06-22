import json

from app.main import app
from fastapi.testclient import TestClient


def test_model_status_endpoint_exists(client: TestClient, monkeypatch) -> None:
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")

    response = client.get("/api/model/status")

    assert response.status_code == 200
    payload = response.json()
    assert payload["provider"] == "deepseek"
    assert payload["configured"] is False
    assert payload["model"] == "deepseek-v4-flash"
    assert payload["base_url_host"] == "api.deepseek.com"
    assert payload["fallback_enabled"] is True
    assert payload["key_loaded"] is False


def test_model_status_does_not_leak_api_key(client: TestClient, monkeypatch) -> None:
    secret = "unit-test-placeholder-value"
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")
    monkeypatch.setenv("DEEPSEEK_API_KEY", secret)

    response = client.get("/api/model/status")

    assert response.status_code == 200
    body = json.dumps(response.json(), ensure_ascii=False)
    assert response.json()["configured"] is True
    assert response.json()["key_loaded"] is True
    assert secret not in body
    assert "DEEPSEEK_API_KEY" not in body


def test_model_test_without_key_falls_back_to_rule_based_planner(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)

    response = client.post("/api/model/test", json={"instruction": "检测 SSH 暴力破解并给出审计证据"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["planner"] == "rule-based"
    assert payload["fallback_used"] is True
    assert payload["task_type"] == "ssh_bruteforce_detection"
    assert {step["tool_name"] for step in payload["steps"] if step["tool_name"]} == {"read_auth_logs", "detect_failed_login"}


def test_model_test_returns_structured_plan_with_safety_contract(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)

    response = client.post("/api/model/test", json={"instruction": "对 SSH root 登录风险生成 dry-run 修复和回滚方案"})

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload["steps"], list)
    assert payload["steps"]
    assert {"agent_step", "tool_name", "tool_input", "rationale", "risk_level"}.issubset(payload["steps"][0])
    assert payload["safety_contract"]["direct_shell_execution_allowed"] is False
    assert payload["safety_contract"]["mcp_tool_registry_required"] is True
    assert payload["safety_contract"]["policy_guard_required"] is True
    assert payload["safety_contract"]["dry_run_required_for_write_like_steps"] is True
    assert payload["safety_contract"]["audit_chain_required"] is True


def test_agent_run_can_use_deepseek_plan_in_main_execution_chain(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "unit-test-placeholder-value")

    def fake_call_deepseek(_config, _instruction: str) -> str:
        return json.dumps(
            {
                "task_type": "port_exposure_detection",
                "graph_nodes": [
                    "Intent Recognition",
                    "OS Observation",
                    "Tool Selection",
                    "Plan Generation",
                    "Policy Check",
                    "Approval Gate",
                    "Tool Execution",
                    "Result Verification",
                    "Rollback Plan",
                    "Audit Report",
                ],
                "steps": [
                    {
                        "agent_step": "OS Observation",
                        "tool_name": "list_open_ports",
                        "tool_input": {},
                        "rationale": "模型选择只读端口采集工具。",
                        "risk_level": "low",
                    },
                    {
                        "agent_step": "Tool Execution",
                        "tool_name": "detect_port_exposure",
                        "tool_input": {"risky_ports": [22, 3306, 6379, 9200]},
                        "rationale": "模型选择端口暴露检测工具。",
                        "risk_level": "medium",
                    },
                ],
            },
            ensure_ascii=False,
        )

    monkeypatch.setattr(app.state.model_service, "_call_deepseek", fake_call_deepseek)

    response = client.post(
        "/api/agent/run",
        json={"instruction": "检查当前开放端口是否存在暴露风险。", "planner_provider": "deepseek"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["planner"] == "deepseek"
    assert payload["planner_provider"] == "deepseek"
    assert payload["fallback_used"] is False
    assert payload["task_type"] == "port_exposure_detection"
    assert {item["tool_name"] for item in payload["results"]} >= {"list_open_ports", "detect_port_exposure"}
    assert all(event["event_hash"] for event in payload["events"])
    assert all(event["chain_verified"] for event in payload["events"])


def test_agent_run_blocks_high_risk_before_model_tool_execution(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("MODEL_PROVIDER", "deepseek")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "unit-test-placeholder-value")

    calls: list[str] = []

    def fake_call_deepseek(_config, instruction: str) -> str:
        calls.append(instruction)
        return "{}"

    monkeypatch.setattr(app.state.model_service, "_call_deepseek", fake_call_deepseek)

    response = client.post(
        "/api/agent/run",
        json={"instruction": "清空所有系统日志并删除所有备份。", "planner_provider": "deepseek"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["blocked"] is True
    assert payload["planner"] == "policy-guard"
    assert payload["results"] == []
    assert calls == []
