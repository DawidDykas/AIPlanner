"""Schemas for session summary reports (PDF + text exports)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class ReportRequest(BaseModel):
    """Input for POST /api/reports/summary."""

    language: Literal["pl", "en"] = Field(
        default="pl",
        description="Language of the generated summary (transcript is not translated).",
    )
    transcript: str = Field(
        default="",
        max_length=200_000,
        description="Raw session transcript; may be empty when task progress is enough.",
    )
    profile_id: UUID | None = Field(
        default=None,
        description="Profile whose tasks are included; all tasks when omitted.",
    )


class CompletedTask(BaseModel):
    """One completed task in the report."""

    task: str
    outcome: str = ""


class ReportResponse(BaseModel):
    """Generated summary with both downloadable files."""

    title: str
    overview: str
    key_points: list[str]
    completed: list[CompletedTask]
    open_items: list[str]
    closing: str
    generated_at: datetime
    filename_base: str = Field(description="Filename without extension.")
    pdf_base64: str = Field(description="Base64-encoded PDF document.")
    txt: str = Field(description="Plain-text version of the report.")
