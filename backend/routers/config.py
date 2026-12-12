"""REST API router for LLM configuration.

Endpoints:
    GET   /api/config/llm - Get the active OpenAI model
    PATCH /api/config/llm - Change the OpenAI model at runtime
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from config import get_settings
from schemas.task import LLMConfigResponse, LLMConfigUpdate

router = APIRouter(prefix="/api/config", tags=["config"])


@router.get(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Get LLM configuration",
    description="Returns the active OpenAI model.",
)
async def get_llm_config() -> LLMConfigResponse:
    """Return the currently configured OpenAI chat model."""
    settings = get_settings()
    return LLMConfigResponse(model=settings.openai_model)


@router.patch(
    "/llm",
    response_model=LLMConfigResponse,
    summary="Update LLM configuration",
    description="Switch the OpenAI chat model at runtime.",
)
async def update_llm_config(data: LLMConfigUpdate, request: Request) -> LLMConfigResponse:
    """Update the OpenAI chat model.

    Input:
        model: str - OpenAI model name (e.g. "gpt-4o")

    Returns:
        Updated LLMConfigResponse
    """
    settings = get_settings()
    if data.model:
        analyzer = getattr(request.app.state, "analyzer", None)
        if analyzer is not None:
            analyzer.langchain.update_model(data.model)
        else:
            settings.openai_model = data.model  # type: ignore

    return LLMConfigResponse(model=settings.openai_model)
