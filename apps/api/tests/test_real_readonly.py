from fastapi.testclient import TestClient


def test_real_readonly_mode_records_live_collection_boundary(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("KYLIN_SENTINEL_MODE", "real_readonly_mode")

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["mode"] == "real_readonly_mode"

    run = client.post("/api/agent/run", json={"instruction": "执行 real_readonly 真实只读系统巡检", "mode": "real_readonly_mode"})
    assert run.status_code == 200
    payload = run.json()

    assert payload["blocked"] is False
    assert payload["task_type"] == "real_readonly_host_observation"
    assert {item["tool_name"] for item in payload["results"]} >= {
        "get_system_overview",
        "list_processes",
        "list_open_ports",
        "list_network_connections",
        "list_service_status",
        "list_disk_usage",
        "read_auth_logs",
    }
    assert all(event["host_info"]["mode"] == "real_readonly_mode" for event in payload["events"])
    assert any("tool_result" in event["evidence"] for event in payload["events"])


def test_real_write_mode_is_disabled_by_default(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("KYLIN_SENTINEL_MODE", "real_write_mode")
    monkeypatch.delenv("KYLIN_SENTINEL_ENABLE_REAL_WRITE", raising=False)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["mode"] == "real_readonly_mode"
    assert health.json()["real_write_enabled"] is False

    policy = client.post("/api/policy/check", json={"instruction": "测试真实写模式", "execution_mode": "real_write_mode"})
    assert policy.status_code == 200
    assert policy.json()["allow"] is False
    assert "BLOCK_REAL_WRITE_MODE_DISABLED" in policy.json()["matched_rules"]
