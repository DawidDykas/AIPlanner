"""LLM configuration API tests (OpenAI and OpenCode)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def test_get_llm_config_returns_provider_and_model() -> None:
    with TestClient(app) as client:
        response = client.get("/api/config/llm")
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] in {"openai", "opencode"}
    assert body["model"]


def test_switch_to_opencode_updates_provider_and_model() -> None:
    with TestClient(app) as client:
        response = client.patch(
            "/api/config/llm",
            json={"provider": "opencode", "model": "deepseek-v4.1-flash"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body == {"provider": "opencode", "model": "deepseek-v4.1-flash"}


def test_switch_back_to_openai() -> None:
    with TestClient(app) as client:
        response = client.patch(
            "/api/config/llm", json={"provider": "openai", "model": "gpt-4o"}
        )
    assert response.status_code == 200
    body = response.json()
    assert body == {"provider": "openai", "model": "gpt-4o"}
