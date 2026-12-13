"""WebSocket handler for real-time audio streaming and task updates.

Protocol:
    Client → Server:
        - audio_chunk: Stream audio data for transcription + analysis
        - start_listening: Begin a listening session
        - stop_listening: End a listening session
        - ping: Keepalive

    Server → Client:
        - transcript: Whisper transcription result
        - task_update: LangChain task completion notification
        - analysis_progress: Progress updates during processing
        - error: Error messages
        - pong: Keepalive response
        - status: Connection/session status
"""

from __future__ import annotations

import asyncio
import json
import logging
import weakref
from collections.abc import Coroutine
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from database import crud

logger = logging.getLogger(__name__)

router = APIRouter(tags=["websocket"])


class ConnectionManager:
    """Manages active WebSocket connections and audio processing sessions.

    Each connection is tracked by its WebSocket instance.
    Sessions are associated with a task list for analysis.
    """

    def __init__(self) -> None:
        self._active_connections: dict[WebSocket, dict[str, Any]] = {}
        # Locks are dropped automatically once no coroutine references them,
        # so long-lived sessions cannot leak one lock per task_list_id.
        self._processing_locks: weakref.WeakValueDictionary[str, asyncio.Lock] = (
            weakref.WeakValueDictionary()
        )
        # Whisper is a shared singleton; serialize calls to the model itself.
        self._transcription_lock = asyncio.Lock()
        # Strong references to background tasks keep them from being garbage
        # collected mid-flight (asyncio only keeps weak refs internally).
        self._background_tasks: set[asyncio.Task[None]] = set()

    def spawn(self, coroutine: Coroutine[Any, Any, None]) -> None:
        """Run a coroutine as a tracked background task."""
        task = asyncio.create_task(coroutine)
        self._background_tasks.add(task)
        task.add_done_callback(self._on_task_done)

    def _on_task_done(self, task: asyncio.Task[None]) -> None:
        """Drop the task reference and log failures that would otherwise vanish."""
        self._background_tasks.discard(task)
        if task.cancelled():
            return
        error = task.exception()
        if error is not None:
            logger.error(
                "Background task failed: %s",
                error,
                exc_info=(type(error), error, error.__traceback__),
            )

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and register a new WebSocket connection.

        Args:
            websocket: FastAPI WebSocket instance
        """
        await websocket.accept()
        self._active_connections[websocket] = {
            "connected_at": datetime.now(UTC),
            "task_list_id": None,
            "listening": False,
        }
        logger.info(
            "WebSocket connected",
            extra={"total_connections": len(self._active_connections)},
        )

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a disconnected WebSocket.

        Args:
            websocket: FastAPI WebSocket instance
        """
        self._active_connections.pop(websocket, None)
        logger.info(
            "WebSocket disconnected",
            extra={"total_connections": len(self._active_connections)},
        )

    def get_session(self, websocket: WebSocket) -> dict[str, Any] | None:
        """Get session data for a connection.

        Args:
            websocket: FastAPI WebSocket instance

        Returns:
            Session dict or None if not connected
        """
        return self._active_connections.get(websocket)

    def update_session(
        self,
        websocket: WebSocket,
        **kwargs: Any,
    ) -> None:
        """Update session data for a connection.

        Args:
            websocket: FastAPI WebSocket instance
            **kwargs: Fields to update in session dict
        """
        if websocket in self._active_connections:
            self._active_connections[websocket].update(kwargs)

    def get_processing_lock(self, task_list_id: str) -> asyncio.Lock:
        """Get or create a processing lock for a task list.

        Prevents concurrent analysis of the same task list.

        Args:
            task_list_id: Task list UUID string

        Returns:
            asyncio.Lock for this task list
        """
        lock = self._processing_locks.get(task_list_id)
        if lock is None:
            lock = asyncio.Lock()
            self._processing_locks[task_list_id] = lock
        return lock

    def get_transcription_lock(self) -> asyncio.Lock:
        """Lock that serializes transcription calls on the shared model."""
        return self._transcription_lock


# Global connection manager
manager = ConnectionManager()


async def _send_json(websocket: WebSocket, data: dict[str, Any]) -> None:
    """Send JSON data to a WebSocket client.

    Args:
        websocket: Target WebSocket
        data: Dictionary to serialize and send
    """
    try:
        await websocket.send_text(json.dumps(data, default=str))
    except Exception as e:
        logger.error("Failed to send WebSocket message: %s", e)


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Main WebSocket endpoint for audio streaming and task updates.

    Handles the full lifecycle:
    1. Connection establishment
    2. Message routing (audio, control, keepalive)
    3. Audio processing pipeline
    4. Disconnection cleanup
    """
    await manager.connect(websocket)

    # Send initial status for the Default profile
    default_profile = await crud.get_default_profile()
    if default_profile is None:
        default_profile = await crud.ensure_default_profile()
    initial_active = len(await crud.get_active_tasks(UUID(default_profile.id)))
    await _send_json(websocket, {
        "type": "status",
        "listening": False,
        "task_list_id": None,
        "active_tasks": initial_active,
        "language": "pl",
        "profile_id": default_profile.id,
    })

    try:
        while True:
            raw_message = await websocket.receive_text()

            try:
                message = json.loads(raw_message)
            except json.JSONDecodeError:
                await _send_json(websocket, {
                    "type": "error",
                    "message": "Invalid JSON message",
                    "code": "INVALID_JSON",
                })
                continue

            msg_type = message.get("type", "")
            session = manager.get_session(websocket)

            # --- Ping/Pong ---
            if msg_type == "ping":
                await _send_json(websocket, {"type": "pong"})
                continue

            # --- Start Listening ---
            if msg_type == "start_listening":
                task_list_id = message.get("task_list_id")
                if not task_list_id:
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "task_list_id is required",
                        "code": "MISSING_TASK_LIST_ID",
                    })
                    continue

                try:
                    UUID(task_list_id)
                except ValueError:
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "Invalid task_list_id format",
                        "code": "INVALID_TASK_LIST_ID",
                    })
                    continue

                language = message.get("language", "pl")
                if language not in ("pl", "en"):
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "language must be 'pl' or 'en'",
                        "code": "INVALID_LANGUAGE",
                    })
                    continue

                raw_profile_id = message.get("profile_id")
                if raw_profile_id is None:
                    profile = await crud.get_default_profile()
                    if profile is None:
                        profile = await crud.ensure_default_profile()
                    profile_id = profile.id
                else:
                    try:
                        profile_uuid = UUID(str(raw_profile_id))
                    except ValueError:
                        await _send_json(websocket, {
                            "type": "error",
                            "message": "Invalid profile_id format",
                            "code": "INVALID_PROFILE_ID",
                        })
                        continue
                    profile = await crud.get_profile(profile_uuid)
                    if profile is None:
                        await _send_json(websocket, {
                            "type": "error",
                            "message": "Profile not found",
                            "code": "PROFILE_NOT_FOUND",
                        })
                        continue
                    profile_id = profile.id

                manager.update_session(
                    websocket,
                    task_list_id=task_list_id,
                    listening=True,
                    language=language,
                    profile_id=profile_id,
                )

                active_tasks = await crud.get_active_tasks(UUID(profile_id))
                await _send_json(websocket, {
                    "type": "status",
                    "listening": True,
                    "task_list_id": task_list_id,
                    "active_tasks": len(active_tasks),
                    "language": language,
                    "profile_id": profile_id,
                })

                logger.info(
                    "Listening started",
                    extra={"task_list_id": task_list_id, "language": language},
                )
                continue

            # --- Stop Listening ---
            if msg_type == "stop_listening":
                manager.update_session(websocket, listening=False)
                session_profile_id = session.get("profile_id") if session else None
                if session_profile_id:
                    active_tasks = len(
                        await crud.get_active_tasks(UUID(session_profile_id))
                    )
                else:
                    active_tasks = len(await crud.get_active_tasks())
                await _send_json(websocket, {
                    "type": "status",
                    "listening": False,
                    "task_list_id": session.get("task_list_id") if session else None,
                    "active_tasks": active_tasks,
                    "language": (session.get("language") if session else None) or "pl",
                    "profile_id": session_profile_id,
                })
                logger.info(
                    "Listening stopped",
                    extra={"task_list_id": session.get("task_list_id") if session else None},
                )
                continue

            # --- Audio Chunk ---
            if msg_type == "audio_chunk":
                if not session or not session.get("listening"):
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "Not listening. Send 'start_listening' first.",
                        "code": "NOT_LISTENING",
                    })
                    continue

                task_list_id = session.get("task_list_id")
                if not task_list_id:
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "No task list associated with this session",
                        "code": "NO_TASK_LIST",
                    })
                    continue

                audio_data = message.get("data", "")
                timestamp = message.get("timestamp", 0.0)

                if not audio_data:
                    await _send_json(websocket, {
                        "type": "error",
                        "message": "Empty audio data",
                        "code": "EMPTY_AUDIO",
                    })
                    continue

                # Process audio in background to avoid blocking
                manager.spawn(
                    _process_audio_chunk(
                        websocket=websocket,
                        audio_b64=audio_data,
                        task_list_id=task_list_id,
                        timestamp=timestamp,
                        language=session.get("language", "pl"),
                        profile_id=session.get("profile_id"),
                    )
                )
                continue

            # --- Unknown message type ---
            await _send_json(websocket, {
                "type": "error",
                "message": f"Unknown message type: {msg_type}",
                "code": "UNKNOWN_MESSAGE_TYPE",
            })

    except WebSocketDisconnect:
        manager.disconnect(websocket)
        logger.info("WebSocket client disconnected normally")
    except Exception as e:
        logger.error("WebSocket error: %s", e)
        manager.disconnect(websocket)


async def _process_audio_chunk(
    websocket: WebSocket,
    audio_b64: str,
    task_list_id: str,
    timestamp: float,
    language: str = "pl",
    profile_id: str | None = None,
) -> None:
    """Transcribe one chunk, then analyze it when the LLM is free.

    Transcription is deliberately decoupled from the LLM: a slow analysis (or
    the extra chunk flushed by pause) must never prevent new transcripts from
    being produced and displayed.

    Args:
        websocket: Client WebSocket for sending results
        audio_b64: Base64-encoded audio data
        task_list_id: Task list UUID string
        timestamp: Audio timestamp in seconds
        language: Processing language (pl/en) from the session
        profile_id: Profile whose active tasks are analyzed
    """
    from services.task_analyzer import TaskAnalyzer

    analyzer: TaskAnalyzer = websocket.app.state.analyzer
    analysis_lock = manager.get_processing_lock(task_list_id)
    transcription_lock = manager.get_transcription_lock()

    logger.debug(
        "Processing audio chunk",
        extra={"task_list_id": task_list_id, "bytes": len(audio_b64)},
    )

    # Step 1: always transcribe (serialized on the shared Whisper model).
    try:
        await _send_json(websocket, {
            "type": "analysis_progress",
            "stage": "transcribing",
            "message": "Transcribing audio...",
            "progress": 0.2,
        })
        async with transcription_lock:
            transcript = await analyzer.transcribe_only(
                audio_b64, mime_type="audio/webm", language=language
            )
    except Exception as e:
        logger.error("Audio transcription failed: %s", e)
        await _send_json(websocket, {
            "type": "error",
            "message": "Processing failed. Check server logs.",
            "code": "PROCESSING_FAILED",
        })
        return

    await _send_json(websocket, {
        "type": "transcript",
        "text": transcript.text,
        "timestamp": timestamp,
        "confidence": transcript.confidence,
        "language": transcript.language,
    })

    if len(transcript.text.strip()) < 5:
        await _send_json(websocket, {
            "type": "analysis_progress",
            "stage": "complete",
            "message": "Analysis complete. 0 task(s) updated.",
            "progress": 1.0,
        })
        return

    # Step 2: analyze only when the previous analysis has finished. Skipping
    # the LLM never loses the transcript above.
    if analysis_lock.locked():
        logger.warning(
            "Skipping LLM analysis; previous one still processing",
            extra={"task_list_id": task_list_id},
        )
        await _send_json(websocket, {
            "type": "analysis_progress",
            "stage": "skipped",
            "message": "Previous analysis still running, skipping LLM",
            "progress": 0.0,
        })
        return

    async with analysis_lock:
        try:
            async def send_analyzing() -> None:
                await _send_json(websocket, {
                    "type": "analysis_progress",
                    "stage": "analyzing",
                    "message": "Analyzing with LLM...",
                    "progress": 0.6,
                })

            result = await analyzer.analyze_transcript(
                transcript.text,
                language=language,
                profile_id=UUID(profile_id) if profile_id else None,
                on_analysis_start=send_analyzing,
            )
            task_updates = result["task_updates"]

            for update in task_updates:
                await _send_json(websocket, {
                    "type": "task_update",
                    "task_id": update["task_id"],
                    "title": update["title"],
                    "status": update["status"],
                    "summary": update["summary"],
                    "llm_response": update["llm_response"],
                    "confidence": update["confidence"],
                    "timestamp": timestamp,
                })

            await _send_json(websocket, {
                "type": "analysis_progress",
                "stage": "complete",
                "message": f"Analysis complete. {len(task_updates)} task(s) updated.",
                "progress": 1.0,
            })
        except Exception as e:
            logger.error("Audio processing failed: %s", e)
            await _send_json(websocket, {
                "type": "error",
                "message": "Processing failed. Check server logs.",
                "code": "PROCESSING_FAILED",
            })
