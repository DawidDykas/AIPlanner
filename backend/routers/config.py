"""REST API router for LLM configuration.

Endpoints:
    GET   /api/config/llm - Get the active LLM provider and model
    PATCH /api/config/llm - Switch provider and/or model at runtime
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from config import Settings, get_settings
from schemas.task import LLMConfigResponse, LLMConfigUpdate

router = APIRouter(prefix="/api/config", tags=["config"])


def _require_key(settings: Settings, provider: str) -> None:
    """Reject switching to a provider whose API key is missing."""
    if provider == "openai" and not settings.openai_api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OPENAI_API_KEY is not configured; cannot switch to OpenAI.",
        )
    if provider == "opencode" and not settings.opencode_api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OPENCODE_API_KEY is not configured; cannot switch to OpenCode.",
        )


def _response(settings: Settings) -> LLMConfigResponse:
    return LLMConfigResponse(provider=settings.llm_provider, model=settings.llm_model)


@router.get(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Get LLM configuration",
    description="Returns the active LLM provider and model.",
)
async def get_llm_config() -> LLMConfigResponse:
    """Return the currently configured LLM provider and model."""
    return _response(get_settings())


@router.patch(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Update LLM configuration",
    description="Switch the LLM provider and/or model at runtime.",
)
async def update_llm_config(data: LLMConfigUpdate, request: Request) -> LLMConfigResponse:
    """Update the LLM provider and/or model.

    Input:
        provider: "openai" or "opencode" (optional)
        model: str - model name (optional)

    Returns:
        Updated LLMConfigResponse

    Raises:
        400: Missing API key for the requested provider
    """
    settings = get_settings()
    analyzer = getattr(request.app.state, "analyzer", None)

    if data.provider is not None:
        _require_key(settings, data.provider)
        if analyzer is not None:
            analyzer.langchain.switch_provider(data.provider)
        else:
            settings.llm_provider = data.provider  # type: ignore

    if data.model is not None:
        if analyzer is not None:
            analyzer.langchain.update_model(data.model)
        elif settings.llm_provider == "opencode":
            settings.opencode_model = data.model  # type: ignore
        else:
            settings.openai_model = data.model  # type: ignore

    return _response(settings)
