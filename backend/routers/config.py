"""REST API router for LLM configuration.

Endpoints:
    GET  /api/config/llm - Get current LLM configuration
    PATCH /api/config/llm - Switch LLM provider/model
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from config import get_settings
from schemas.task import LLMConfigResponse, LLMConfigUpdate

router = APIRouter(prefix="/api/config", tags=["config"])


@router.get(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Get LLM configuration",
    description="Returns current LLM provider and model settings.",
)
async def get_llm_config() -> LLMConfigResponse:
    """Get current LLM configuration.

    Returns:
        LLMConfigResponse with provider, model, and available_providers
    """
    settings = get_settings()
    return LLMConfigResponse(
        provider=settings.llm_provider,
        model=settings.openai_model
        if settings.llm_provider == "openai"
        else settings.ollama_model,
        available_providers=["openai", "ollama"],
    )


@router.patch(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Update LLM configuration",
    description="Switch LLM provider and/or model at runtime.",
)
async def update_llm_config(data: LLMConfigUpdate, request: Request) -> LLMConfigResponse:
    """Update LLM provider configuration.

    Input:
        provider: str  - "openai" or "ollama"
        model: str     - Optional model name

    Returns:
        Updated LLMConfigResponse

    Raises:
        400: Invalid provider or missing credentials
    """

    if data.provider not in ("openai", "ollama"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported provider: {data.provider}. Must be 'openai' or 'ollama'.",
        )

    settings = get_settings()
    if data.provider == "openai" and not settings.openai_api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OPENAI_API_KEY is not configured; cannot switch to OpenAI.",
        )

    analyzer = getattr(request.app.state, "analyzer", None)
    if analyzer is not None:
        analyzer.langchain.switch_provider(data.provider, data.model)
    else:
        settings.llm_provider = data.provider  # type: ignore
        if data.model:
            if data.provider == "openai":
                settings.openai_model = data.model  # type: ignore
            else:
                settings.ollama_model = data.model  # type: ignore

    return LLMConfigResponse(
        provider=settings.llm_provider,
        model=settings.openai_model
        if settings.llm_provider == "openai"
        else settings.ollama_model,
        available_providers=["openai", "ollama"],
    )
