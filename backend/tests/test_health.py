"""Smoke tests: the application boots and reports health.

These are intentionally dependency-free (no DB rows, no providers) and guard
against import-time regressions and broken router registration.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def test_root_returns_ok() -> None:
    with TestClient(app) as client:
        response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ai-planner"}


def test_health_reports_providers() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["whisper_provider"] in {"faster-whisper", "openai"}
    assert body["whisper_model"]
