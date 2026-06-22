from collections.abc import Iterator
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[3]
API_DIR = ROOT / "apps" / "api"
for path in (ROOT, API_DIR):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

os.environ.setdefault("KYLIN_SENTINEL_DISABLE_SECRET_FILE", "true")

from app.main import app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        test_client.post("/api/demo/reset")
        yield test_client
        test_client.post("/api/demo/reset")
