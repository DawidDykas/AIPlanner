"""Task profile API tests (snapshot + reset)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def _create_task(client: TestClient, title: str) -> dict:
    response = client.post("/api/tasks", json={"title": title})
    assert response.status_code == 201
    return response.json()


def test_profile_snapshot_and_reset() -> None:
    with TestClient(app) as client:
        for title in ("A", "B", "C"):
            _create_task(client, title)

        created = client.post("/api/profiles", json={"name": "Demo"})
        assert created.status_code == 201
        profile = created.json()
        assert profile["name"] == "Demo"
        assert profile["task_count"] == 3

        listed = client.get("/api/profiles").json()["profiles"]
        assert [item["id"] for item in listed] == [profile["id"]]

        tasks = client.get("/api/tasks").json()["tasks"]
        client.patch(f"/api/tasks/{tasks[0]['id']}", json={"status": "completed"})
        client.delete(f"/api/tasks/{tasks[1]['id']}")

        reset = client.post(f"/api/profiles/{profile['id']}/reset")
        assert reset.status_code == 200
        restored = reset.json()["tasks"]
        assert [task["title"] for task in restored] == ["A", "B", "C"]
        assert [task["order"] for task in restored] == [0, 1, 2]
        assert all(task["status"] == "pending" for task in restored)
        assert all(task["summary"] == "" for task in restored)

        assert client.delete(f"/api/profiles/{profile['id']}").status_code == 204
        assert client.get("/api/profiles").json()["profiles"] == []


def test_cannot_save_an_empty_task_list() -> None:
    with TestClient(app) as client:
        response = client.post("/api/profiles", json={"name": "Empty"})
    assert response.status_code == 400


def test_reset_unknown_profile_returns_404() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/api/profiles/00000000-0000-0000-0000-000000000000/reset"
        )
    assert response.status_code == 404


def test_blank_profile_can_be_edited_and_applied() -> None:
    with TestClient(app) as client:
        created = client.post(
            "/api/profiles", json={"name": "Blank", "items": []}
        )
        assert created.status_code == 201
        profile_id = created.json()["id"]
        assert created.json()["task_count"] == 0

        detail = client.get(f"/api/profiles/{profile_id}").json()
        assert detail["items"] == []

        added = client.post(
            f"/api/profiles/{profile_id}/items",
            json={"title": "A", "description": "first"},
        )
        assert added.status_code == 201
        assert [item["title"] for item in added.json()["items"]] == ["A"]

        added = client.post(
            f"/api/profiles/{profile_id}/items", json={"title": "B"}
        )
        assert [item["title"] for item in added.json()["items"]] == ["A", "B"]

        edited = client.patch(
            f"/api/profiles/{profile_id}/items/0",
            json={"title": "A2", "description": "edited"},
        )
        assert edited.status_code == 200
        assert edited.json()["items"][0] == {
            "title": "A2",
            "description": "edited",
        }

        renamed = client.patch(
            f"/api/profiles/{profile_id}", json={"name": "Blank 2"}
        )
        assert renamed.json()["name"] == "Blank 2"

        removed = client.delete(f"/api/profiles/{profile_id}/items/1")
        assert [item["title"] for item in removed.json()["items"]] == ["A2"]

        reset = client.post(f"/api/profiles/{profile_id}/reset")
        assert [task["title"] for task in reset.json()["tasks"]] == ["A2"]
        assert reset.json()["tasks"][0]["description"] == "edited"
