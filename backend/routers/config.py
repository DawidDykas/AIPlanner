"""REST API router for LLM configuration.

Endpoints:
    GET   /api/config/llm - Get the active LLM provider and model
    PATCH /api/config/llm - Switch provider and/or model at runtime

The active provider/model live on ``LangChainService``; ``Settings`` is an
immutable startup configuration.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from config import Settings, get_settings
from schemas.task import LLMConfigResponse, LLMConfigUpdate
from services.langchain_service import LangChainService

router = APIRouter(prefix="/api/config", tags=["config"])


def _service(request: Request) -> LangChainService:
    """Return the long-lived analyzer's LangChain service."""
    analyzer = getattr(request.app.state, "analyzer", None)
    if analyzer is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Analyzer is not initialized.",
        )
    return analyzer.langchain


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


def _response(service: LangChainService) -> LLMConfigResponse:
    return LLMConfigResponse(provider=service.provider, model=service.model)


@router.get(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Get LLM configuration",
    description="Returns the active LLM provider and model.",
)
async def get_llm_config(request: Request) -> LLMConfigResponse:
    """Return the currently active LLM provider and model."""
    return _response(_service(request))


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
    service = _service(request)

    if data.provider is not None and data.provider != service.provider:
        _require_key(settings, data.provider)
        service.switch_provider(data.provider)

    if data.model is not None:
        service.update_model(data.model)

    return _response(service)
