"""LangChainService provider wiring tests (no network)."""

from __future__ import annotations

import langchain_openai

from config import Settings
from services.langchain_service import LangChainService, language_instruction


def _capture_client(monkeypatch) -> dict:
    captured: dict = {}

    class FakeChat:
        def __init__(self, **kwargs) -> None:
            captured.update(kwargs)

    monkeypatch.setattr(langchain_openai, "ChatOpenAI", FakeChat)
    return captured


def test_opencode_client_uses_base_url_and_key(monkeypatch) -> None:
    captured = _capture_client(monkeypatch)
    settings = Settings(
        llm_provider="opencode",
        opencode_api_key="oc_sk_test",
        opencode_model="deepseek-v4.1-flash",
        opencode_base_url="https://opencode.ai/inference/openai/v1",
    )

    LangChainService(settings)._get_llm()

    assert captured["model"] == "deepseek-v4.1-flash"
    assert captured["api_key"] == "oc_sk_test"
    assert captured["base_url"] == "https://opencode.ai/inference/openai/v1"
    headers = captured["default_headers"]
    assert headers["x-opencode-session"]
    assert headers["User-Agent"] == "aiplanner/0.1"


def test_openai_client_has_no_custom_base_url(monkeypatch) -> None:
    captured = _capture_client(monkeypatch)
    settings = Settings(
        llm_provider="openai",
        openai_api_key="sk-test",
        openai_model="gpt-4o",
    )

    LangChainService(settings)._get_llm()

    assert captured["model"] == "gpt-4o"
    assert captured["api_key"] == "sk-test"
    assert "base_url" not in captured


def test_language_instruction_selects_output_language() -> None:
    assert "Polish" in language_instruction("pl")
    assert "English" in language_instruction("en")
    assert "same language" in language_instruction("de")
