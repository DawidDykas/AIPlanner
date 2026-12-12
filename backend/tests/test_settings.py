"""Settings tests (path derivation, validation)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from config import Settings


def test_settings_are_immutable() -> None:
    mutable: Any = Settings()
    with pytest.raises(ValidationError):
        mutable.openai_model = "changed"


def test_data_dir_is_derived_from_sqlite_url() -> None:
    settings = Settings(database_url="sqlite+aiosqlite:////tmp/aiplanner/db.sqlite")
    assert settings.data_dir == Path("/tmp/aiplanner")


def test_data_dir_supports_relative_paths() -> None:
    settings = Settings(database_url="sqlite+aiosqlite:///./data/aiplanner.db")
    assert settings.data_dir == Path("data")


def test_data_dir_falls_back_for_non_sqlite_urls() -> None:
    settings = Settings(database_url="postgresql+asyncpg://localhost/db")
    assert settings.data_dir == Path("./data")


def test_env_file_is_absolute_and_points_at_repo_root() -> None:
    env_file = Path(Settings.model_config["env_file"])
    assert env_file.is_absolute()
    assert env_file.name == ".env"


def test_validate_or_raise_rejects_missing_key() -> None:
    settings = Settings(openai_api_key="")
    with pytest.raises(RuntimeError):
        settings.validate_or_raise()


def test_validate_or_raise_accepts_configured_key() -> None:
    Settings(openai_api_key="sk-test").validate_or_raise()


def test_whisper_is_local_by_default() -> None:
    assert Settings().whisper_provider == "faster-whisper"


def test_validate_or_raise_rejects_missing_opencode_key() -> None:
    with pytest.raises(RuntimeError):
        Settings(llm_provider="opencode", opencode_api_key="").validate_or_raise()


def test_validate_or_raise_accepts_opencode_key() -> None:
    Settings(llm_provider="opencode", opencode_api_key="oc_sk_test").validate_or_raise()


def test_llm_model_follows_provider() -> None:
    settings = Settings(
        llm_provider="opencode",
        opencode_model="deepseek-v4.1-flash",
        openai_model="gpt-4o",
    )
    assert settings.llm_model == "deepseek-v4.1-flash"
