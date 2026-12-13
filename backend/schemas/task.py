"""Pydantic schemas for task-related API operations."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class TaskStatus(str, Enum):
    """Task lifecycle status."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------


class TaskCreate(BaseModel):
    """Schema for creating a new task.

    Input:
        title: str          - Task title / topic to cover (1-500 chars)
        description: str    - Optional detailed description
        order: int          - Sort order in list (0-indexed)
    """

    title: str = Field(
        ...,
        min_length=1,
        max_length=500,
        description="Task title / topic to cover during conversation",
        examples=["Omów architekturę mikroserwisów"],
    )
    description: str = Field(
        default="",
        max_length=2000,
        description="Optional detailed description or notes",
        examples=["Podział na services, komunikacja, API Gateway"],
    )
    order: int | None = Field(
        default=None,
        ge=0,
        description="Sort order in the task list (0-indexed); appended if omitted",
    )
    profile_id: UUID | None = Field(
        default=None,
        description="Profile the task belongs to; defaults to the Default profile",
    )


class TaskUpdate(BaseModel):
    """Schema for updating an existing task (all fields optional).

    Input:
        title: str          - New title
        description: str    - New description
        status: TaskStatus  - New status
        order: int          - New sort order
    """

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=500,
        description="New task title",
    )
    description: str | None = Field(
        default=None,
        max_length=2000,
        description="New description",
    )
    status: TaskStatus | None = Field(
        default=None,
        description="New task status",
    )
    order: int | None = Field(
        default=None,
        ge=0,
        description="New sort order",
    )


class TaskReorderItem(BaseModel):
    """Single item in a reorder request.

    Input:
        id: UUID   - Task ID
        order: int - New position
    """

    id: UUID
    order: int = Field(ge=0)


class TaskReorderRequest(BaseModel):
    """Schema for reordering tasks.

    Input:
        items: list[TaskReorderItem] - Ordered list of task positions
    """

    items: list[TaskReorderItem] = Field(
        ...,
        min_length=1,
        description="List of task IDs with their new order positions",
    )


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------


class TaskResponse(BaseModel):
    """Schema for a single task in API responses.

    Output:
        id: UUID
        title: str
        description: str
        status: TaskStatus
        order: int
        summary: str                  - LLM-generated summary when completed
        llm_response: str             - Full LLM response
        confidence: float | None      - LLM confidence score (0.0-1.0)
        created_at: datetime
        updated_at: datetime
        completed_at: datetime | None
    """

    id: UUID
    title: str
    description: str
    status: TaskStatus
    order: int
    summary: str = ""
    llm_response: str = ""
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None

    model_config = {"from_attributes": True}


class TaskListResponse(BaseModel):
    """Schema for a list of tasks.

    Output:
        tasks: list[TaskResponse]
        total: int
    """

    tasks: list[TaskResponse]
    total: int


class TaskCreateResponse(BaseModel):
    """Schema returned after creating a task.

    Output:
        id: UUID
        title: str
        status: TaskStatus
        created_at: datetime
    """

    id: UUID
    title: str
    status: TaskStatus
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# LLM Config schemas
# ---------------------------------------------------------------------------


class LLMConfigResponse(BaseModel):
    """Current LLM configuration.

    Output:
        provider: "openai" or "opencode"
        model: str - active chat model
    """

    provider: Literal["openai", "opencode"]
    model: str


class LLMConfigUpdate(BaseModel):
    """Update the LLM provider and/or model.

    Input:
        provider: "openai" or "opencode" (optional)
        model: str - model name (optional)
    """

    provider: Literal["openai", "opencode"] | None = Field(
        default=None,
        description="LLM provider",
        examples=["opencode"],
    )
    model: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Chat model name",
        examples=["deepseek-v4.1-flash"],
    )
