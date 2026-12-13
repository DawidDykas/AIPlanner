"""SQLAlchemy ORM models for the AI Planner."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Float, String, Text, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """Base class for all ORM models."""

    pass


class Task(Base):
    """Task model - represents a single topic/task to be covered.

    Columns:
        id: UUID primary key
        title: Task title (1-500 chars)
        description: Optional detailed description
        status: pending | in_progress | completed | failed
        order: Sort position in list
        summary: LLM-generated short summary (populated on completion)
        llm_response: Full LLM response text
        confidence: LLM confidence score (0.0-1.0)
        created_at: Record creation timestamp
        updated_at: Last update timestamp
        completed_at: Timestamp when task was marked completed
    """

    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    title: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
    )
    description: Mapped[str] = mapped_column(
        Text,
        default="",
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False,
    )
    order: Mapped[int] = mapped_column(
        default=0,
        nullable=False,
    )
    summary: Mapped[str] = mapped_column(
        Text,
        default="",
        nullable=False,
    )
    llm_response: Mapped[str] = mapped_column(
        Text,
        default="",
        nullable=False,
    )
    confidence: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    def __repr__(self) -> str:
        return f"<Task(id={self.id}, title='{self.title}', status='{self.status}')>"


class TaskProfile(Base):
    """A named workspace; tasks belong to exactly one profile.

    Columns:
        id: UUID primary key
        name: Profile name shown in the UI
        is_default: True for the auto-created Default profile
        created_at: Record creation timestamp
    """

    __tablename__ = "task_profiles"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<TaskProfile(id={self.id}, name='{self.name}')>"


class ProfileTask(Base):
    """Membership of a task in a profile (one profile per task in practice)."""

    __tablename__ = "profile_tasks"

    profile_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    task_id: Mapped[str] = mapped_column(String(36), primary_key=True)
