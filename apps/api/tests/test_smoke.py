from fastapi.testclient import TestClient


def test_health_smoke(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "kylin-sentinel-x"
    assert payload["mode"] in {"demo_mode", "real_readonly_mode", "real_write_mode"}


def test_system_overview_smoke(client: TestClient) -> None:
    response = client.get("/api/system/overview")

    assert response.status_code == 200
    payload = response.json()
    assert payload["summary"]["audit_chain"] == "enabled"
    assert payload["summary"]["open_port_count"] >= 1
    assert payload["host_info"]["mode"] in {"demo_mode", "real_readonly_mode", "real_write_mode"}


def test_tools_smoke(client: TestClient) -> None:
    response = client.get("/api/tools")

    assert response.status_code == 200
    payload = response.json()
    assert payload["count"] >= 19
    tool_names = {tool["name"] for tool in payload["tools"]}
    assert {"read_auth_logs", "detect_failed_login", "patch_ssh_config_dry_run", "rollback_file_dry_run"}.issubset(tool_names)


def test_audit_events_endpoint_smoke(client: TestClient) -> None:
    run = client.post("/api/agent/run", json={"instruction": "检测 SSH 暴力破解并给出审计证据"})
    assert run.status_code == 200

    response = client.get("/api/audit/events")
    assert response.status_code == 200
    payload = response.json()
    assert payload["count"] >= 1
    assert any(event["trace_id"] == run.json()["trace_id"] for event in payload["events"])
