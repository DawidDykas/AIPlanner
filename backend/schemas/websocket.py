"""Pydantic schemas for WebSocket message protocol.

These are reference types for the protocol; the runtime router parses raw JSON
so it can return granular error codes (INVALID_JSON, MISSING_TASK_LIST_ID, ...).
"""

from __future__ import annotations

from enum import Enum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------


class WSClientMessageType(str, Enum):
    """Messages sent from client to server."""

    AUDIO_CHUNK = "audio_chunk"
    START_LISTENING = "start_listening"
    STOP_LISTENING = "stop_listening"
    PING = "ping"


class WSServerMessageType(str, Enum):
    """Messages sent from server to client."""

    TRANSCRIPT = "transcript"
    TASK_UPDATE = "task_update"
    ANALYSIS_PROGRESS = "analysis_progress"
    ERROR = "error"
    PONG = "pong"
    STATUS = "status"


# ---------------------------------------------------------------------------
# Client → Server messages
# ---------------------------------------------------------------------------


class WSAudioChunk(BaseModel):
    """Audio data chunk from client.

    Input:
        type: "audio_chunk"
        data: str             - Base64-encoded audio data (PCM/WAV/WEBM)
        task_list_id: UUID    - Which task list this session belongs to
        timestamp: float      - Audio timestamp in seconds
    """

    type: Literal["audio_chunk"] = "audio_chunk"
    data: str = Field(..., description="Base64-encoded audio chunk")
    task_list_id: UUID = Field(..., description="Associated task list ID")
    timestamp: float = Field(..., ge=0, description="Audio timestamp in seconds")


class WSStartListening(BaseModel):
    """Request to start audio analysis session.

    Input:
        type: "start_listening"
        task_list_id: UUID    - Session/task list to analyze against
        language: "pl"|"en"   - Processing language (Whisper + LLM output)
    """

    type: Literal["start_listening"] = "start_listening"
    task_list_id: UUID
    language: Literal["pl", "en"] = "pl"
    profile_id: UUID | None = None


class WSStopListening(BaseModel):
    """Request to stop audio analysis.

    Input:
        type: "stop_listening"
    """

    type: Literal["stop_listening"] = "stop_listening"


class WSPing(BaseModel):
    """Client keepalive ping.

    Input:
        type: "ping"
    """

    type: Literal["ping"] = "ping"


# ---------------------------------------------------------------------------
# Server → Client messages
# ---------------------------------------------------------------------------


class WSTranscript(BaseModel):
    """Transcription result from Whisper.

    Output:
        type: "transcript"
        text: str                - Transcribed text
        timestamp: float         - Audio timestamp
        confidence: float        - Transcription confidence (0.0-1.0)
        language: str            - Detected language code
    """

    type: Literal["transcript"] = "transcript"
    text: str
    timestamp: float
    confidence: float = Field(ge=0.0, le=1.0)
    language: str = "pl"


class WSTaskUpdate(BaseModel):
    """Task status update from LangChain analysis.

    Output:
        type: "task_update"
        task_id: UUID
        title: str               - Task title
        status: str              - "pending" | "in_progress" | "completed" | "failed"
        summary: str             - LLM-generated short summary
        llm_response: str        - Full LLM response
        confidence: float        - Analysis confidence (0.0-1.0)
        timestamp: float         - Audio timestamp when detected
    """

    type: Literal["task_update"] = "task_update"
    task_id: UUID
    title: str = ""
    status: Literal["pending", "in_progress", "completed", "failed"]
    summary: str = ""
    llm_response: str = ""
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    timestamp: float = 0.0


class WSAnalysisProgress(BaseModel):
    """Progress update during analysis.

    Output:
        type: "analysis_progress"
        stage: str               - "transcribing" | "analyzing" | "complete"
        message: str             - Human-readable progress message
        progress: float          - 0.0 to 1.0
    """

    type: Literal["analysis_progress"] = "analysis_progress"
    stage: Literal["transcribing", "analyzing", "complete", "skipped"]
    message: str
    progress: float = Field(ge=0.0, le=1.0)


class WSError(BaseModel):
    """Error message from server.

    Output:
        type: "error"
        message: str             - Human-readable error description
        code: str                - Machine-readable error code
    """

    type: Literal["error"] = "error"
    message: str
    code: str


class WSPong(BaseModel):
    """Server keepalive pong.

    Output:
        type: "pong"
    """

    type: Literal["pong"] = "pong"


class WSStatus(BaseModel):
    """Connection status / session info.

    Output:
        type: "status"
        listening: bool          - Whether server is processing audio
        task_list_id: UUID | None
        active_tasks: int        - Number of pending/in_progress tasks
    """

    type: Literal["status"] = "status"
    listening: bool
    task_list_id: UUID | None = None
    active_tasks: int = 0
    language: Literal["pl", "en"] = "pl"


# ---------------------------------------------------------------------------
# Union types for serialization
# ---------------------------------------------------------------------------

WSClientMessage = WSAudioChunk | WSStartListening | WSStopListening | WSPing
WSServerMessage = (
    WSTranscript | WSTaskUpdate | WSAnalysisProgress | WSError | WSPong | WSStatus
)
