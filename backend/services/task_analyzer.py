"""Task analyzer - bridges Whisper transcription with LangChain analysis.

This service coordinates the full pipeline:
1. Receives audio chunks from WebSocket
2. Sends to Whisper for transcription
3. Fetches active tasks from database
4. Sends transcription + tasks to LangChain for analysis
5. Updates completed tasks in database
6. Returns results for WebSocket broadcasting
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from config import Settings, get_settings
from database import crud
from schemas.task import TaskStatus
from services.langchain_service import LangChainService
from services.whisper_service import TranscriptionResult, WhisperService

logger = logging.getLogger(__name__)

TranscriptCallback = Callable[[TranscriptionResult], Awaitable[None]]
ProgressCallback = Callable[[], Awaitable[None]]


class TaskAnalyzer:
    """Orchestrates the full audio → transcription → LLM analysis → task update pipeline.

    This is the core service that ties Whisper and LangChain together.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        """Initialize the task analyzer.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        self._whisper = WhisperService(self._settings)
        self._langchain = LangChainService(self._settings)

        logger.info("TaskAnalyzer initialized")

    @property
    def langchain(self) -> LangChainService:
        """Access the LangChain service for provider management."""
        return self._langchain

    async def process_audio_chunk(
        self,
        audio_b64: str,
        task_list_id: UUID,
        *,
        mime_type: str = "audio/webm",
        language: str = "pl",
        profile_id: UUID | None = None,
        on_transcript: TranscriptCallback | None = None,
        on_analysis_start: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        """Process a single audio chunk through the full pipeline.

        This is the main entry point called by the WebSocket handler.

        Args:
            audio_b64: Base64-encoded audio data
            task_list_id: UUID of the task list to analyze against
            mime_type: Audio MIME type (default: audio/webm)
            language: Processing language (pl/en) for Whisper and LLM output
            profile_id: Profile whose active tasks are analyzed
            on_transcript: Optional callback fired as soon as transcription is
                ready, so the client can display it before LLM analysis.
            on_analysis_start: Optional callback fired right before the LLM call.

        Returns:
            Dictionary with keys:
                - transcript: TranscriptionResult
                - analysis: AnalysisResult
                - task_updates: list of dicts with updated task data

        Raises:
            RuntimeError: If any step in the pipeline fails
            ValueError: If input data is invalid
        """
        logger.info(
            "Processing audio chunk",
            extra={
                "task_list_id": str(task_list_id),
                "mime_type": mime_type,
                "language": language,
                "profile_id": str(profile_id) if profile_id else None,
            },
        )

        # Step 1: Transcribe audio with Whisper
        try:
            transcript = await self.transcribe_only(
                audio_b64, mime_type=mime_type, language=language
            )
            logger.info(
                "Transcription complete",
                extra={
                    "text_length": len(transcript.text),
                    "language": transcript.language,
                    "confidence": transcript.confidence,
                },
            )
        except Exception as e:
            logger.error("Transcription failed: %s", e)
            raise RuntimeError(f"Transcription failed: {e}") from e

        # Emit the transcript as soon as it is available, before any LLM work.
        if on_transcript is not None:
            await on_transcript(transcript)

        analysis_result = await self.analyze_transcript(
            transcript.text,
            language=language,
            profile_id=profile_id,
            on_analysis_start=on_analysis_start,
        )
        return {"transcript": transcript, **analysis_result}

    async def analyze_transcript(
        self,
        transcription: str,
        *,
        language: str = "pl",
        profile_id: UUID | None = None,
        on_analysis_start: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        """Run LLM analysis for an already-transcribed chunk.

        Kept separate from transcription so the WebSocket handler can keep
        transcribing new audio while a slow LLM analysis is still running.

        Returns:
            Dictionary with ``analysis`` and ``task_updates``.

        Raises:
            RuntimeError: If the LLM call fails.
        """
        if len(transcription.strip()) < 5:
            logger.info("Transcription too short, skipping analysis")
            return {"analysis": None, "task_updates": []}

        # Fetch active tasks from database
        active_tasks = await crud.get_active_tasks(profile_id)
        if not active_tasks:
            logger.info("No active tasks to analyze")
            return {"analysis": None, "task_updates": []}

        # Format tasks for LangChain
        task_dicts = [
            {
                "id": task.id,
                "title": task.title,
                "description": task.description,
                "status": task.status,
            }
            for task in active_tasks
        ]

        if on_analysis_start is not None:
            await on_analysis_start()
        try:
            analysis = await self._langchain.analyze_transcription(
                transcription=transcription,
                tasks=task_dicts,
                language=language,
            )
        except Exception as e:
            logger.error("LangChain analysis failed: %s", e)
            raise RuntimeError(f"LangChain analysis failed: {e}") from e

        # Update database for completed tasks
        task_updates = []
        for task_result in analysis.results:
            if task_result.completed and task_result.task_id:
                try:
                    task_uuid = UUID(task_result.task_id)
                    updated_task = await crud.update_task_by_llm(
                        task_uuid,
                        status=TaskStatus.COMPLETED.value,
                        summary=task_result.summary,
                        llm_response=task_result.llm_response,
                        confidence=task_result.confidence,
                    )
                    if updated_task:
                        task_updates.append({
                            "task_id": str(updated_task.id),
                            "title": updated_task.title,
                            "status": updated_task.status,
                            "summary": updated_task.summary,
                            "llm_response": updated_task.llm_response,
                            "confidence": updated_task.confidence,
                        })
                        logger.info(
                            "Task marked as completed",
                            extra={
                                "task_id": task_result.task_id,
                                "confidence": task_result.confidence,
                            },
                        )
                except Exception as e:
                    logger.error(
                        "Failed to update task %s: %s", task_result.task_id, e
                    )

        return {"analysis": analysis, "task_updates": task_updates}

    async def transcribe_only(
        self,
        audio_b64: str,
        *,
        mime_type: str = "audio/webm",
        language: str = "pl",
    ) -> TranscriptionResult:
        """Transcribe audio without analysis (for preview/debugging).

        Args:
            audio_b64: Base64-encoded audio data
            mime_type: Audio MIME type
            language: Forced transcription language (pl/en)

        Returns:
            TranscriptionResult
        """
        return await self._whisper.transcribe_base64(
            audio_b64, mime_type=mime_type, language=language
        )
