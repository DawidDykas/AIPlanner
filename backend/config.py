"""
Application configuration.

Loads settings from environment variables with sensible defaults.
Supports OpenAI and Ollama as LLM providers, OpenAI Whisper and faster-whisper for transcription.
"""

from __future__ import annotations

from enum import Enum
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings

# Repository root, independent of the current working directory. The project
# keeps a single .env at the root (docker compose and `cd backend` both work).
PROJECT_ROOT = Path(__file__).resolve().parent.parent


class LLMProvider(str, Enum):
    """Supported LLM providers."""

    OPENAI = "openai"
    OLLAMA = "ollama"


class WhisperProvider(str, Enum):
    """Supported Whisper transcription providers."""

    OPENAI = "openai"
    FASTER_WHISPER = "faster-whisper"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # --- LLM ---
    llm_provider: Literal["openai", "ollama"] = Field(
        default="openai",
        description="LLM provider to use: 'openai' or 'ollama'",
    )
    openai_api_key: str = Field(
        default="",
        description="OpenAI API key (required when llm_provider=openai)",
    )
    openai_model: str = Field(
        default="gpt-4o",
        description="OpenAI model name",
    )
    ollama_base_url: str = Field(
        default="http://localhost:11434",
        description="Ollama server base URL",
    )
    ollama_model: str = Field(
        default="llama3.1",
        description="Ollama model name",
    )

    # --- Whisper ---
    whisper_provider: Literal["openai", "faster-whisper"] = Field(
        default="openai",
        description="Whisper transcription provider",
    )
    openai_whisper_model: str = Field(
        default="whisper-1",
        description="OpenAI Whisper model name",
    )
    faster_whisper_model: str = Field(
        default="medium",
        description="faster-whisper model size: tiny, base, small, medium, large-v2",
    )
    faster_whisper_device: str = Field(
        default="cpu",
        description="Device for faster-whisper: cpu, cuda",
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

    @property
    def requires_openai(self) -> bool:
        """Check if any service requires an OpenAI API key."""
        return self.llm_provider == "openai" or self.whisper_provider == "openai"

    def validate_for_provider(self) -> list[str]:
        """Validate configuration for the selected providers.
        
        Returns:
            List of warning/error messages. Empty if config is valid.
        """
        warnings = []
        if self.llm_provider == "openai" and not self.openai_api_key:
            warnings.append(
                "OPENAI_API_KEY is required when LLM_PROVIDER=openai. "
                "Set it in .env or switch to LLM_PROVIDER=ollama"
            )
        if self.whisper_provider == "openai" and not self.openai_api_key:
            warnings.append(
                "OPENAI_API_KEY is required when WHISPER_PROVIDER=openai. "
                "Set it in .env or switch to WHISPER_PROVIDER=faster-whisper"
            )
        return warnings

    def validate_or_raise(self) -> None:
        """Raise if the selected providers cannot work with current settings.

        Raises:
            RuntimeError: If an OpenAI-backed provider is selected without a key.
        """
        if self.requires_openai and not self.openai_api_key:
            raise RuntimeError(
                "OPENAI_API_KEY is required because an OpenAI-backed provider is "
                "selected. Set OPENAI_API_KEY in .env, or use Ollama + "
                "faster-whisper."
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
    }


@lru_cache
def get_settings() -> Settings:
    """Cached singleton for application settings."""
    return Settings()
