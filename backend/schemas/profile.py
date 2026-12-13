"""Pydantic schemas for editable task profiles."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ProfileItem(BaseModel):
    """One editable task inside a profile."""

    title: str = Field(..., min_length=1, max_length=500, examples=["Omów demo"])
    description: str = Field(default="", max_length=2000)


class ProfileItemUpdate(BaseModel):
    """Partial update of a profile item."""

    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = Field(default=None, max_length=2000)


class ProfileCreate(BaseModel):
    """Create a profile.

    Input:
        name: str - profile label (1-120 chars)
        items: optional list; omitted means "snapshot the current task list"
    """

    name: str = Field(..., min_length=1, max_length=120, examples=["Demo klienta"])
    items: list[ProfileItem] | None = None


class ProfileUpdate(BaseModel):
    """Rename a profile."""

    name: str = Field(..., min_length=1, max_length=120)


class ProfileResponse(BaseModel):
    """Profile summary in the list."""

    id: UUID
    name: str
    task_count: int
    created_at: datetime


class ProfileDetail(BaseModel):
    """Profile with its editable items."""

    id: UUID
    name: str
    items: list[ProfileItem]
    created_at: datetime


class ProfileListResponse(BaseModel):
    """All saved profiles, newest first."""

    profiles: list[ProfileResponse]
