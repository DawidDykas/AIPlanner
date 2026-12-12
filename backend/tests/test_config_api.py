"""LLM configuration API tests (OpenAI-only)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def test_get_llm_config_returns_active_model() -> None:
    with TestClient(app) as client:
        response = client.get("/api/config/llm")
    assert response.status_code == 200
    assert response.json()["model"]


def test_updating_model_is_reflected_in_config() -> None:
    with TestClient(app) as client:
        updated = client.patch("/api/config/llm", json={"model": "gpt-4o-mini"})
        assert updated.status_code == 200
        assert updated.json() == {"model": "gpt-4o-mini"}

        fetched = client.get("/api/config/llm")
        assert fetched.json()["model"] == "gpt-4o-mini"
