"""REST task API tests (status transitions and ordering)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def test_completed_at_is_cleared_when_task_is_reopened() -> None:
    with TestClient(app) as client:
        created = client.post("/api/tasks", json={"title": "Reopen me"})
        assert created.status_code == 201
        task_id = created.json()["id"]

        completed = client.patch(f"/api/tasks/{task_id}", json={"status": "completed"})
        assert completed.status_code == 200
        assert completed.json()["completed_at"] is not None

        reopened = client.patch(f"/api/tasks/{task_id}", json={"status": "pending"})
        assert reopened.status_code == 200
        assert reopened.json()["completed_at"] is None
