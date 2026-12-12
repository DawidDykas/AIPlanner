"""Pydantic schemas for task profiles."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ProfileCreate(BaseModel):
    """Create a profile from the current task list.

    Input:
        name: str - profile label (1-120 chars)
    """

    name: str = Field(..., min_length=1, max_length=120, examples=["Demo klienta"])


class ProfileResponse(BaseModel):
    """A saved task-list snapshot.

    Output:
        id: UUID
        name: str
        task_count: int
        created_at: datetime
    """

    id: UUID
    name: str
    task_count: int
    created_at: datetime


class ProfileListResponse(BaseModel):
    """All saved profiles, newest first."""

    profiles: list[ProfileResponse]
