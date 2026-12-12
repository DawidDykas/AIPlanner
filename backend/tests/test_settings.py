"""Settings tests (path derivation, provider validation)."""

from __future__ import annotations

from pathlib import Path

import pytest

from config import Settings


def test_data_dir_is_derived_from_sqlite_url() -> None:
    settings = Settings(database_url="sqlite+aiosqlite:////tmp/aiplanner/db.sqlite")
    assert settings.data_dir == Path("/tmp/aiplanner")


def test_data_dir_supports_relative_paths() -> None:
    settings = Settings(database_url="sqlite+aiosqlite:///./data/aiplanner.db")
    assert settings.data_dir == Path("data")


def test_data_dir_falls_back_for_non_sqlite_urls() -> None:
    settings = Settings(database_url="postgresql+asyncpg://localhost/db")
    assert settings.data_dir == Path("./data")


def test_validate_for_provider_reports_missing_openai_key() -> None:
    settings = Settings(
        llm_provider="openai",
        whisper_provider="faster-whisper",
        openai_api_key="",
    )
    warnings = settings.validate_for_provider()
    assert any("OPENAI_API_KEY" in warning for warning in warnings)


def test_env_file_is_absolute_and_points_at_repo_root() -> None:
    env_file = Path(Settings.model_config["env_file"])
    assert env_file.is_absolute()
    assert env_file.name == ".env"


def test_validate_or_raise_rejects_missing_key_for_openai_provider() -> None:
    settings = Settings(
        llm_provider="ollama",
        whisper_provider="openai",
        openai_api_key="",
    )
    with pytest.raises(RuntimeError):
        settings.validate_or_raise()


def test_validate_or_raise_accepts_local_providers() -> None:
    Settings(
        llm_provider="ollama",
        whisper_provider="faster-whisper",
        openai_api_key="",
    ).validate_or_raise()
