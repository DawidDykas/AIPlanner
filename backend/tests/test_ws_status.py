"""WebSocket status message tests."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from main import app


def test_status_reports_active_task_count() -> None:
    with TestClient(app) as client:
        for title in ("pierwszy", "drugi"):
            assert client.post("/api/tasks", json={"title": title}).status_code == 201

        session_id = str(uuid.uuid4())
        with client.websocket_connect("/ws") as ws:
            initial = ws.receive_json()
            assert initial["type"] == "status"
            assert initial["active_tasks"] == 2

            ws.send_json({"type": "start_listening", "task_list_id": session_id})
            started = ws.receive_json()
            assert started["listening"] is True
            assert started["active_tasks"] == 2

            ws.send_json({"type": "stop_listening"})
            stopped = ws.receive_json()
            assert stopped["listening"] is False
            assert stopped["active_tasks"] == 2
