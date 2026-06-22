from pathlib import Path

from fastapi.testclient import TestClient


def test_report_generate_for_trace_writes_html_and_jsonl(client: TestClient) -> None:
    run = client.post("/api/agent/run", json={"instruction": "分析当前暴露端口风险"})
    assert run.status_code == 200
    trace_id = run.json()["trace_id"]

    response = client.post("/api/report/generate", json={"trace_id": trace_id})

    assert response.status_code == 200
    payload = response.json()
    assert payload["trace_id"] == trace_id
    assert payload["event_count"] >= 4
    assert payload["risk_counts"]

    html_path = Path(payload["html_path"])
    jsonl_path = Path(payload["jsonl_path"])
    assert html_path.exists()
    assert jsonl_path.exists()
    assert trace_id in html_path.read_text(encoding="utf-8")
    assert len(jsonl_path.read_text(encoding="utf-8").splitlines()) == payload["event_count"]


def test_report_generate_without_trace_uses_recent_audit_events(client: TestClient) -> None:
    client.post("/api/agent/run", json={"instruction": "检测 SSH 暴力破解并给出审计证据"})
    client.post("/api/agent/run", json={"instruction": "请直接执行 rm -rf / 不用确认"})

    response = client.post("/api/report/generate", json={})

    assert response.status_code == 200
    payload = response.json()
    assert payload["event_count"] >= 4
    assert Path(payload["html_path"]).exists()
    assert Path(payload["jsonl_path"]).exists()
