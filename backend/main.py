"""AI Planner - FastAPI Application Entry Point.

Sets up:
- FastAPI app with lifespan management
- CORS middleware
- Database initialization
- Router registration
- Structured logging
"""

from __future__ import annotations

import logging
import sys
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from database.connection import close_db, init_db

# ---------------------------------------------------------------------------
# Logging configuration
# ---------------------------------------------------------------------------


def setup_logging(level: str = "INFO") -> None:
    """Configure structured logging for the application.

    Args:
        level: Log level string (DEBUG, INFO, WARNING, ERROR, CRITICAL)
    """
    log_format = (
        "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s"
    )
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format=log_format,
        handlers=[logging.StreamHandler(sys.stdout)],
    )
    # Reduce noise from third-party libraries
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    logging.getLogger("openai").setLevel(logging.WARNING)
    logging.getLogger("langchain").setLevel(logging.INFO)


# ---------------------------------------------------------------------------
# Application lifespan
# ---------------------------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage application startup and shutdown.

    Startup:
        - Initialize database tables
        - Log configuration

    Shutdown:
        - Close database connections
    """
    settings = get_settings()
    setup_logging(settings.log_level)
    logger = logging.getLogger(__name__)

    logger.info("Starting AI Planner backend")
    logger.info(
        f"LLM Provider: {settings.llm_provider} | "
        f"Whisper Provider: {settings.whisper_provider}"
    )

    # Long-lived services: the Whisper model and LLM client are expensive to
    # build, so they are created once per process and shared by every
    # WebSocket session (instead of per audio chunk).
    from services.task_analyzer import TaskAnalyzer

    app.state.analyzer = TaskAnalyzer(settings)

    # Create database tables
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    await init_db()

    # Validate provider configuration
    settings_check = get_settings()
    config_warnings = settings_check.validate_for_provider()
    if config_warnings:
        for warning in config_warnings:
            logger.warning(f"CONFIG WARNING: {warning}")
        both_openai = (
            settings_check.llm_provider == "openai"
            and settings_check.whisper_provider == "openai"
        )
        if both_openai and not settings_check.openai_api_key:
            logger.error(
                "CRITICAL: No OPENAI_API_KEY set and both providers require it. "
                "Set OPENAI_API_KEY in .env or switch to Ollama + faster-whisper. "
                "Server will start but audio analysis will fail."
            )
    else:
        logger.info("Provider configuration validated OK")

    logger.info("Database initialized")

    yield

    # Shutdown
    logger.info("Shutting down AI Planner backend")
    await close_db()
    logger.info("Database connections closed")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------


def create_app() -> FastAPI:
    """Create and configure the FastAPI application.

    Returns:
        Configured FastAPI instance with all routes and middleware
    """
    settings = get_settings()

    app = FastAPI(
        title="AI Planner",
        description=(
            "AI-powered task planner using LangChain. "
            "Listens to conversation via microphone, transcribes with Whisper, "
            "and tracks task completion using LLM analysis."
        ),
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register routers
    from routers.config import router as config_router
    from routers.tasks import router as tasks_router
    from routers.websocket import router as ws_router

    app.include_router(tasks_router)
    app.include_router(config_router)
    app.include_router(ws_router)

    @app.get("/", tags=["health"])
    async def root() -> dict[str, str]:
        """Health check endpoint."""
        return {"status": "ok", "service": "ai-planner"}

    @app.get("/health", tags=["health"])
    async def health_check() -> dict[str, str]:
        """Detailed health check."""
        return {
            "status": "healthy",
            "service": "ai-planner",
            "version": "0.1.0",
            "llm_provider": settings.llm_provider,
            "whisper_provider": settings.whisper_provider,
        }

    return app


app = create_app()


# ---------------------------------------------------------------------------
# Development entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info",
    )
