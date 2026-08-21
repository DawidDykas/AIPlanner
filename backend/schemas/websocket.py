"""Pydantic schemas for WebSocket message protocol."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Optional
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

    type: str = Field(default="audio_chunk", Literal=True)
    data: str = Field(..., description="Base64-encoded audio chunk")
    task_list_id: UUID = Field(..., description="Associated task list ID")
    timestamp: float = Field(..., ge=0, description="Audio timestamp in seconds")


class WSStartListening(BaseModel):
    """Request to start audio analysis session.

    Input:
        type: "start_listening"
        task_list_id: UUID    - Task list to analyze against
    """

    type: str = Field(default="start_listening", Literal=True)
    task_list_id: UUID


class WSStopListening(BaseModel):
    """Request to stop audio analysis.

    Input:
        type: "stop_listening"
    """

    type: str = Field(default="stop_listening", Literal=True)


class WSPing(BaseModel):
    """Client keepalive ping.

    Input:
        type: "ping"
    """

    type: str = Field(default="ping", Literal=True)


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

    type: str = "transcript"
    text: str
    timestamp: float
    confidence: float = Field(ge=0.0, le=1.0)
    language: str = "pl"


class WSTaskUpdate(BaseModel):
    """Task status update from LangChain analysis.

    Output:
        type: "task_update"
        task_id: UUID
        status: str              - "pending" | "in_progress" | "completed" | "failed"
        summary: str             - LLM-generated short summary
        llm_response: str        - Full LLM response
        confidence: float        - Analysis confidence (0.0-1.0)
        timestamp: float         - Audio timestamp when detected
    """

    type: str = "task_update"
    task_id: UUID
    status: str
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

    type: str = "analysis_progress"
    stage: str
    message: str
    progress: float = Field(ge=0.0, le=1.0)


class WSError(BaseModel):
    """Error message from server.

    Output:
        type: "error"
        message: str             - Human-readable error description
        code: str                - Machine-readable error code
    """

    type: str = "error"
    message: str
    code: str


class WSPong(BaseModel):
    """Server keepalive pong.

    Output:
        type: "pong"
    """

    type: str = "pong"


class WSStatus(BaseModel):
    """Connection status / session info.

    Output:
        type: "status"
        listening: bool          - Whether server is processing audio
        task_list_id: UUID | None
        active_tasks: int        - Number of pending/in_progress tasks
    """

    type: str = "status"
    listening: bool
    task_list_id: Optional[UUID] = None
    active_tasks: int = 0


# ---------------------------------------------------------------------------
# Union types for serialization
# ---------------------------------------------------------------------------

WSClientMessage = WSAudioChunk | WSStartListening | WSStopListening | WSPing
WSServerMessage = (
    WSTranscript | WSTaskUpdate | WSAnalysisProgress | WSError | WSPong | WSStatus
)
