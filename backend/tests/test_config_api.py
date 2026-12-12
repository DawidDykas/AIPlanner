"""LLM configuration API tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def test_get_llm_config_reports_current_provider() -> None:
    with TestClient(app) as client:
        response = client.get("/api/config/llm")
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "ollama"
    assert body["available_providers"] == ["openai", "ollama"]


def test_switching_to_openai_without_key_is_rejected() -> None:
    with TestClient(app) as client:
        response = client.patch("/api/config/llm", json={"provider": "openai"})
    assert response.status_code == 400
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_switching_provider_updates_settings() -> None:
    with TestClient(app) as client:
        response = client.patch(
            "/api/config/llm", json={"provider": "ollama", "model": "llama3.2"}
        )
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "ollama"
    assert body["model"] == "llama3.2"
