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

    # --- OpenAI (LLM + Whisper) ---
    openai_api_key: str = Field(
        default="",
        description="OpenAI API key (required)",
    )
    openai_model: str = Field(
        default="gpt-4o",
        description="OpenAI chat model used for task analysis",
    )
    openai_whisper_model: str = Field(
        default="whisper-1",
        description="OpenAI Whisper transcription model (when whisper_provider=openai)",
    )

    # --- Whisper (local by default) ---
    whisper_provider: Literal["faster-whisper", "openai"] = Field(
        default="faster-whisper",
        description="Transcription backend: local faster-whisper or OpenAI API",
    )
    faster_whisper_model: str = Field(
        default="medium",
        description="faster-whisper model size: tiny, base, small, medium, large-v2",
    )
    faster_whisper_device: str = Field(
        default="cpu",
        description="Device for faster-whisper: cpu or cuda",
    )

    # --- Application ---
    audio_chunk_duration: int = Field(
        default=5,
        ge=1,
        le=30,
        description="Audio chunk duration in seconds for streaming",
    )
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

    def validate_or_raise(self) -> None:
        """Raise if the configuration cannot work.

        Raises:
            RuntimeError: If ``OPENAI_API_KEY`` is missing.
        """
        if not self.openai_api_key:
            raise RuntimeError(
                "OPENAI_API_KEY is required for LLM task analysis. Set it in .env. "
                "(Whisper transcription runs locally via faster-whisper.)"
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
    }


@lru_cache
def get_settings() -> Settings:
    """Cached singleton for application settings."""
    return Settings()
