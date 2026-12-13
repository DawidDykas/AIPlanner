"""Application configuration.

The app is OpenAI-only: both LLM task analysis and Whisper transcription use
the OpenAI API, so a single ``OPENAI_API_KEY`` is required.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings

# Repository root, independent of the current working directory. The project
# keeps a single .env at the root (docker compose and `cd backend` both work).
PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # --- LLM provider ---
    llm_provider: Literal["openai", "opencode"] = Field(
        default="openai",
        description="LLM backend: OpenAI API or OpenCode inference",
    )

    # --- OpenAI (LLM + optional Whisper) ---
    openai_api_key: str = Field(
        default="",
        description="OpenAI API key (required when llm_provider=openai)",
    )
    openai_model: str = Field(
        default="gpt-4o",
        description="OpenAI chat model used for task analysis",
    )
    openai_whisper_model: str = Field(
        default="whisper-1",
        description="OpenAI Whisper transcription model (when whisper_provider=openai)",
    )

    # --- OpenCode inference (OpenAI-compatible) ---
    opencode_api_key: str = Field(
        default="",
        description="OpenCode API key (oc_sk_...), required when llm_provider=opencode",
    )
    opencode_base_url: str = Field(
        default="https://opencode.ai/inference/go/openai/v1",
        description=(
            "OpenCode OpenAI-compatible base URL. Go subscription: "
            "/inference/go/openai/v1; workspace balance: /inference/openai/v1"
        ),
    )
    opencode_model: str = Field(
        default="deepseek-v4.1-flash",
        description="OpenCode model ID used for task analysis",
    )

    # --- Whisper (local by default) ---
    whisper_provider: Literal["faster-whisper", "openai"] = Field(
        default="faster-whisper",
        description="Transcription backend: local faster-whisper or OpenAI API",
    )
    faster_whisper_model: str = Field(
        default="large-v3-turbo",
        description=(
            "faster-whisper model: tiny, base, small, medium, "
            "large-v2, large-v3, large-v3-turbo"
        ),
    )
    faster_whisper_compute_type: str = Field(
        default="int8",
        description="faster-whisper compute type: int8 (CPU, fast) or float32/float16",
    )
    faster_whisper_device: str = Field(
        default="cpu",
        description="Device for faster-whisper: cpu or cuda",
    )

    # --- Application ---
    database_url: str = Field(
        default="sqlite+aiosqlite:///./data/aiplanner.db",
        description="Async database connection string",
    )
    cors_origins: str = Field(
        default="http://localhost:5173",
        description="Comma-separated CORS origins",
    )
    log_level: str = Field(
        default="INFO",
        description="Logging level",
    )

    @property
    def llm_model(self) -> str:
        """Active chat model for the selected LLM provider."""
        return self.openai_model if self.llm_provider == "openai" else self.opencode_model

    def validate_or_raise(self) -> None:
        """Raise if the configuration cannot work.

        Raises:
            RuntimeError: If the selected LLM provider (or the OpenAI Whisper
                backend) has no API key configured.
        """
        if self.llm_provider == "openai" and not self.openai_api_key:
            raise RuntimeError(
                "OPENAI_API_KEY is required when LLM_PROVIDER=openai. Set it in .env "
                "or switch to LLM_PROVIDER=opencode."
            )
        if self.llm_provider == "opencode" and not self.opencode_api_key:
            raise RuntimeError(
                "OPENCODE_API_KEY (oc_sk_...) is required when LLM_PROVIDER=opencode."
            )
        if self.whisper_provider == "openai" and not self.openai_api_key:
            raise RuntimeError(
                "OPENAI_API_KEY is required when WHISPER_PROVIDER=openai. Set it in "
                ".env or use WHISPER_PROVIDER=faster-whisper."
            )

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def data_dir(self) -> Path:
        """Directory that must exist before the database is created.

        Derived from the SQLite URL so a custom DATABASE_URL points at the
        right location. Non-SQLite URLs fall back to ./data.
        """
        prefix = "sqlite+aiosqlite:///"
        if self.database_url.startswith(prefix):
            db_path = Path(self.database_url[len(prefix):])
            return db_path.parent
        return Path("./data")

    model_config = {
        "env_file": str(PROJECT_ROOT / ".env"),
        "env_file_encoding": "utf-8",
        "case_sensitive": False,
        "extra": "ignore",
        "frozen": True,
    }


@lru_cache
def get_settings() -> Settings:
    """Cached singleton for application settings."""
    return Settings()
