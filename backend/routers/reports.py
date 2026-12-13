"""Session summary reports: LLM-written content rendered as PDF + text.

Endpoints:
    POST /api/reports/summary - generate a summary from the transcript/tasks
"""

from __future__ import annotations

import base64
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, status

from database import crud
from schemas.report import CompletedTask, ReportRequest, ReportResponse
from services import report_service

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post(
    "/summary",
    response_model=ReportResponse,
    summary="Generate a session summary (PDF + text)",
    description=(
        "Asks the LLM to write a structured summary from the transcript and "
        "the profile's tasks, then renders it as a styled PDF plus a plain "
        "text file. Both files are returned inline (base64 / text)."
    ),
)
async def generate_summary_report(
    data: ReportRequest, request: Request
) -> ReportResponse:
    analyzer = getattr(request.app.state, "analyzer", None)
    if analyzer is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Analyzer is not initialized.",
        )

    profile = None
    if data.profile_id is not None:
        profile = await crud.get_profile(data.profile_id)
        if profile is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Profile not found",
            )

    tasks = await crud.get_all_tasks(data.profile_id)
    if not data.transcript.strip() and not tasks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nothing to summarise: no transcript and no tasks.",
        )

    task_dicts = [
        {
            "title": task.title,
            "status": task.status,
            "summary": task.summary,
            "description": task.description,
        }
        for task in tasks
    ]

    try:
        raw_summary = await analyzer.langchain.generate_summary(
            data.transcript,
            task_dicts,
            language=data.language,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    try:
        summary = report_service.normalize_summary(raw_summary)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Invalid summary response: {exc}",
        ) from exc
    generated_at = datetime.now(UTC)
    meta = report_service.ReportMeta(
        language=data.language,
        profile_name=profile.name
        if profile is not None
        else ("Wszystkie zadania" if data.language == "pl" else "All tasks"),
        generated_at=generated_at,
        provider=analyzer.langchain.provider,
        model=analyzer.langchain.model,
        transcript_chars=len(data.transcript.strip()),
        task_total=len(tasks),
        task_completed=sum(1 for task in tasks if task.status == "completed"),
    )

    pdf_bytes = report_service.build_pdf(summary, meta)
    txt = report_service.build_text(summary, meta)

    return ReportResponse(
        title=summary["title"],
        overview=summary["overview"],
        key_points=summary["key_points"],
        completed=[CompletedTask(**item) for item in summary["completed"]],
        open_items=summary["open_items"],
        closing=summary["closing"],
        generated_at=generated_at,
        filename_base=f"aiplanner-summary-{generated_at:%Y%m%d-%H%M}",
        pdf_base64=base64.b64encode(pdf_bytes).decode("ascii"),
        txt=txt,
    )
