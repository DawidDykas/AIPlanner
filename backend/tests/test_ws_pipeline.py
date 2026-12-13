"""End-to-end WebSocket pipeline tests.

Providers are replaced with fakes so the full protocol (start_listening ->
audio_chunk -> transcript -> task_update -> complete) runs without network.
"""

from __future__ import annotations

import asyncio
import threading
import uuid
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from main import app
from services.langchain_service import AnalysisResult, TaskAnalysisResult
from services.task_analyzer import TaskAnalyzer
from services.whisper_service import TranscriptionResult


def _fake_analysis(transcription: str, tasks: list[dict]) -> AnalysisResult:
    return AnalysisResult(
        transcript=transcription,
        results=tuple(
            TaskAnalysisResult(
                task_id=str(task["id"]),
                task_title=str(task["title"]),
                completed=True,
                summary="Omowiono temat",
                llm_response="Szczegolowa odpowiedz",
                confidence=0.9,
            )
            for task in tasks
        ),
        overall_confidence=0.9,
    )


@pytest.fixture()
def transcribe_calls() -> dict[str, Any]:
    return {"transcribe": 0}


@pytest.fixture()
def client(
    monkeypatch: pytest.MonkeyPatch, transcribe_calls: dict[str, Any]
) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        analyzer: TaskAnalyzer = app.state.analyzer
        calls = transcribe_calls

        async def fake_transcribe(
            audio_data: bytes,
            *,
            mime_type: str = "audio/webm",
            language: str = "pl",
        ) -> TranscriptionResult:
            _ = (audio_data, mime_type)
            calls["transcribe"] += 1
            calls["language"] = language
            return TranscriptionResult(
                text="omowilismy architekture mikroserwisow",
                language=language,
                confidence=0.9,
                duration=5.0,
            )

        async def fake_analyze(
            transcription: str, tasks: list[dict], *, language: str = "pl"
        ) -> AnalysisResult:
            calls["analyze_language"] = language
            return _fake_analysis(transcription, tasks)

        monkeypatch.setattr(analyzer._whisper, "transcribe_base64", fake_transcribe)
        monkeypatch.setattr(
            analyzer._langchain, "analyze_transcription", fake_analyze
        )
        yield test_client


def _collect_until_complete(ws: WebSocketTestSession) -> list[dict]:
    messages: list[dict] = []
    while True:
        message = ws.receive_json()
        messages.append(message)
        if message.get("type") == "analysis_progress" and message.get("stage") == "complete":
            return messages


def test_pipeline_reuses_one_analyzer_and_completes_task(
    client: TestClient, transcribe_calls: dict[str, Any]
) -> None:
    created = client.post("/api/tasks", json={"title": "Architektura"})
    assert created.status_code == 201
    task_id = created.json()["id"]

    session_id = str(uuid.uuid4())
    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["type"] == "status"
        ws.send_json({"type": "start_listening", "task_list_id": session_id,
                      "language": "en"})
        assert ws.receive_json()["listening"] is True

        # Two chunks in a row: both must go through the same analyzer instance.
        # The first completes the task; the second then has no active tasks.
        for index, timestamp in enumerate((0.0, 5.0)):
            ws.send_json(
                {
                    "type": "audio_chunk",
                    "data": "AAAA",
                    "task_list_id": session_id,
                    "timestamp": timestamp,
                }
            )
            messages = _collect_until_complete(ws)
            types = [m["type"] for m in messages]
            stages = [m.get("stage") for m in messages]
            assert types[0] == "analysis_progress"
            assert stages[0] == "transcribing"
            assert "transcript" in types
            updates = [m for m in messages if m["type"] == "task_update"]
            if index == 0:
                assert len(updates) == 1
                assert updates[0]["task_id"] == task_id
                assert updates[0]["title"] == "Architektura"
                # Transcript must be emitted before the LLM stage starts, and
                # the LLM stage before the task update.
                transcript_at = types.index("transcript")
                analyzing_at = stages.index("analyzing")
                update_at = types.index("task_update")
                assert transcript_at < analyzing_at < update_at
            else:
                # No active tasks left: transcript is still emitted, but the
                # LLM analysis stage is skipped entirely.
                assert updates == []
                assert "analyzing" not in stages

    assert transcribe_calls["transcribe"] == 2
    assert transcribe_calls["language"] == "en"
    assert transcribe_calls["analyze_language"] == "en"

    stored = client.get(f"/api/tasks/{task_id}").json()
    assert stored["status"] == "completed"
    assert stored["confidence"] == 0.9


def test_transcription_continues_while_llm_is_busy(monkeypatch) -> None:
    """A slow LLM analysis must not stop new chunks from being transcribed."""
    analysis_started = threading.Event()
    release_analysis = threading.Event()
    transcribe_calls = {"n": 0}

    with TestClient(app) as client:
        analyzer = app.state.analyzer

        async def fake_transcribe(
            audio_data: bytes,
            *,
            mime_type: str = "audio/webm",
            language: str = "pl",
        ) -> TranscriptionResult:
            _ = (audio_data, mime_type)
            transcribe_calls["n"] += 1
            return TranscriptionResult(
                text=f"chunk {transcribe_calls['n']} omowilismy architekture",
                language=language,
                confidence=0.9,
                duration=5.0,
            )

        async def slow_analyze(
            transcription: str, tasks: list[dict], *, language: str = "pl"
        ) -> AnalysisResult:
            _ = language
            analysis_started.set()
            await asyncio.to_thread(release_analysis.wait)
            return _fake_analysis(transcription, tasks)

        monkeypatch.setattr(analyzer._whisper, "transcribe_base64", fake_transcribe)
        monkeypatch.setattr(
            analyzer._langchain, "analyze_transcription", slow_analyze
        )

        client.post("/api/tasks", json={"title": "Architektura"})

        session_id = str(uuid.uuid4())
        with client.websocket_connect("/ws") as ws:
            ws.receive_json()  # initial status
            ws.send_json(
                {
                    "type": "start_listening",
                    "task_list_id": session_id,
                    "language": "pl",
                }
            )
            ws.receive_json()

            ws.send_json(
                {
                    "type": "audio_chunk",
                    "data": "AAAA",
                    "task_list_id": session_id,
                    "timestamp": 0.0,
                }
            )
            # Drain chunk 1 until the LLM has actually started.
            while True:
                message = ws.receive_json()
                if message.get("stage") == "analyzing":
                    break
            assert analysis_started.wait(5)

            # The LLM is still blocked; chunk 2 must still be transcribed.
            ws.send_json(
                {
                    "type": "audio_chunk",
                    "data": "BBBB",
                    "task_list_id": session_id,
                    "timestamp": 5.0,
                }
            )
            saw_second_transcript = False
            while not saw_second_transcript:
                message = ws.receive_json()
                if message.get("type") == "transcript" and message.get(
                    "text", ""
                ).startswith("chunk 2"):
                    saw_second_transcript = True
                if message.get("stage") == "skipped":
                    break

            release_analysis.set()
            assert saw_second_transcript
