"""WebSocket protocol error handling and control messages."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from main import app


def _connect(client: TestClient):
    return client.websocket_connect("/ws")


def test_ping_returns_pong() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        assert ws.receive_json()["type"] == "status"
        ws.send_json({"type": "ping"})
        assert ws.receive_json() == {"type": "pong"}


def test_invalid_json_is_rejected() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_text("not json")
        message = ws.receive_json()
        assert message["type"] == "error"
        assert message["code"] == "INVALID_JSON"


def test_unknown_message_type_is_rejected() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "nope"})
        message = ws.receive_json()
        assert message["code"] == "UNKNOWN_MESSAGE_TYPE"


def test_start_listening_requires_task_list_id() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "start_listening"})
        message = ws.receive_json()
        assert message["code"] == "MISSING_TASK_LIST_ID"


def test_start_listening_rejects_non_uuid() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "start_listening", "task_list_id": "default-list"})
        message = ws.receive_json()
        assert message["code"] == "INVALID_TASK_LIST_ID"


def test_start_listening_rejects_unknown_language() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({
            "type": "start_listening",
            "task_list_id": str(uuid.uuid4()),
            "language": "de",
        })
        message = ws.receive_json()
        assert message["code"] == "INVALID_LANGUAGE"


def test_start_listening_reports_language() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({
            "type": "start_listening",
            "task_list_id": str(uuid.uuid4()),
            "language": "en",
        })
        message = ws.receive_json()
        assert message["listening"] is True
        assert message["language"] == "en"


def test_audio_chunk_before_listening_is_rejected() -> None:
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "audio_chunk", "data": "AAAA", "timestamp": 0.0})
        message = ws.receive_json()
        assert message["code"] == "NOT_LISTENING"


def test_empty_audio_chunk_is_rejected() -> None:
    session_id = str(uuid.uuid4())
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "start_listening", "task_list_id": session_id})
        assert ws.receive_json()["listening"] is True
        ws.send_json(
            {"type": "audio_chunk", "data": "", "task_list_id": session_id, "timestamp": 0.0}
        )
        message = ws.receive_json()
        assert message["code"] == "EMPTY_AUDIO"


def test_stop_listening_returns_status() -> None:
    session_id = str(uuid.uuid4())
    with TestClient(app) as client, _connect(client) as ws:
        ws.receive_json()
        ws.send_json({"type": "start_listening", "task_list_id": session_id,
                      "language": "en"})
        ws.receive_json()
        ws.send_json({"type": "stop_listening"})
        message = ws.receive_json()
        assert message["type"] == "status"
        assert message["listening"] is False
        assert message["language"] == "en"
