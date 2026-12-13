"""Pydantic schemas for task profiles."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ProfileCreate(BaseModel):
    """Create an empty profile."""

    name: str = Field(..., min_length=1, max_length=120, examples=["Demo klienta"])


class ProfileResponse(BaseModel):
    """Profile summary with its task count."""

    id: UUID
    name: str
    is_default: bool
    task_count: int
    created_at: datetime


class ProfileListResponse(BaseModel):
    """All profiles, Default first."""

    profiles: list[ProfileResponse]
