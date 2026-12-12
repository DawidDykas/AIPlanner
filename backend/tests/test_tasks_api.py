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


def test_tasks_are_appended_in_order_when_order_is_omitted() -> None:
    with TestClient(app) as client:
        for title in ("pierwszy", "drugi", "trzeci"):
            created = client.post("/api/tasks", json={"title": title})
            assert created.status_code == 201

        tasks = client.get("/api/tasks").json()["tasks"]
        assert [task["order"] for task in tasks] == [0, 1, 2]


def test_reorder_respects_explicit_order_values() -> None:
    with TestClient(app) as client:
        ids = {}
        for title in ("A", "B", "C"):
            ids[title] = client.post("/api/tasks", json={"title": title}).json()["id"]

        response = client.post(
            "/api/tasks/reorder",
            json={
                "items": [
                    {"id": ids["C"], "order": 0},
                    {"id": ids["A"], "order": 1},
                    {"id": ids["B"], "order": 2},
                ]
            },
        )
        assert response.status_code == 200

        tasks = client.get("/api/tasks").json()["tasks"]
        assert [task["title"] for task in tasks] == ["C", "A", "B"]


def test_task_crud_roundtrip() -> None:
    with TestClient(app) as client:
        created = client.post(
            "/api/tasks", json={"title": "CRUD", "description": "desc"}
        )
        assert created.status_code == 201
        task_id = created.json()["id"]

        fetched = client.get(f"/api/tasks/{task_id}")
        assert fetched.status_code == 200
        assert fetched.json()["title"] == "CRUD"

        listed = client.get("/api/tasks").json()["tasks"]
        assert any(task["id"] == task_id for task in listed)

        updated = client.patch(
            f"/api/tasks/{task_id}", json={"title": "CRUD v2", "status": "in_progress"}
        )
        assert updated.status_code == 200
        assert updated.json()["title"] == "CRUD v2"
        assert updated.json()["status"] == "in_progress"

        assert client.delete(f"/api/tasks/{task_id}").status_code == 204
        assert client.get(f"/api/tasks/{task_id}").status_code == 404
