"""Task profile API tests: membership, reset and deletion."""

from __future__ import annotations

from fastapi.testclient import TestClient

from main import app


def _profiles(client: TestClient) -> list[dict]:
    return client.get("/api/profiles").json()["profiles"]


def test_default_profile_is_created_automatically() -> None:
    with TestClient(app) as client:
        profiles = _profiles(client)
        assert len(profiles) == 1
        assert profiles[0]["name"] == "Default"
        assert profiles[0]["is_default"] is True
        assert profiles[0]["task_count"] == 0

        default_id = profiles[0]["id"]
        assert client.delete(f"/api/profiles/{default_id}").status_code == 400


def test_tasks_belong_to_profiles_and_are_filtered() -> None:
    with TestClient(app) as client:
        default_id = _profiles(client)[0]["id"]

        created = client.post("/api/profiles", json={"name": "Klient A"})
        assert created.status_code == 201
        profile = created.json()
        assert profile["is_default"] is False
        assert profile["task_count"] == 0

        added = client.post(
            f"/api/profiles/{profile['id']}/tasks",
            json={"title": "A1", "description": "first"},
        )
        assert added.status_code == 201
        task_id = added.json()["id"]

        client.post(
            f"/api/profiles/{profile['id']}/tasks", json={"title": "A2"}
        )
        client.post("/api/tasks", json={"title": "Default task"})

        scoped = client.get(
            "/api/tasks", params={"profile_id": profile["id"]}
        ).json()
        assert [task["title"] for task in scoped["tasks"]] == ["A1", "A2"]

        default_tasks = client.get(
            "/api/tasks", params={"profile_id": default_id}
        ).json()
        assert [task["title"] for task in default_tasks["tasks"]] == ["Default task"]

        assert client.delete(
            f"/api/profiles/{profile['id']}/tasks/{task_id}"
        ).status_code == 204
        remaining = client.get(f"/api/profiles/{profile['id']}/tasks").json()
        assert [task["title"] for task in remaining["tasks"]] == ["A2"]


def test_reset_returns_tasks_to_pending_without_touching_titles() -> None:
    with TestClient(app) as client:
        profile = client.post(
            "/api/profiles", json={"name": "Reset"}
        ).json()
        created = client.post(
            f"/api/profiles/{profile['id']}/tasks", json={"title": "R1"}
        ).json()

        client.patch(
            f"/api/tasks/{created['id']}",
            json={
                "status": "completed",
                "summary": "done",
                "llm_response": "text",
                "confidence": 0.9,
            },
        )
        before = client.get(f"/api/tasks/{created['id']}").json()
        assert before["status"] == "completed"
        assert before["completed_at"] is not None

        reset = client.post(f"/api/profiles/{profile['id']}/reset")
        assert reset.status_code == 200
        task = reset.json()["tasks"][0]
        assert task["title"] == "R1"
        assert task["status"] == "pending"
        assert task["summary"] == ""
        assert task["llm_response"] == ""
        assert task["confidence"] is None
        assert task["completed_at"] is None


def test_deleting_a_profile_deletes_its_tasks_only() -> None:
    with TestClient(app) as client:
        profile = client.post(
            "/api/profiles", json={"name": "Temp"}
        ).json()
        client.post(
            f"/api/profiles/{profile['id']}/tasks", json={"title": "T1"}
        )
        client.post("/api/tasks", json={"title": "Keep"})

        assert client.delete(f"/api/profiles/{profile['id']}").status_code == 204
        all_tasks = client.get("/api/tasks").json()["tasks"]
        assert [task["title"] for task in all_tasks] == ["Keep"]
        assert [item["name"] for item in _profiles(client)] == ["Default"]


def test_unknown_profile_returns_404() -> None:
    missing = "00000000-0000-0000-0000-000000000000"
    with TestClient(app) as client:
        assert client.get(f"/api/profiles/{missing}/tasks").status_code == 404
        assert client.post(f"/api/profiles/{missing}/reset").status_code == 404


def test_websocket_start_listening_scopes_to_the_profile() -> None:
    with TestClient(app) as client:
        profile = client.post(
            "/api/profiles", json={"name": "WS"}
        ).json()
        client.post(
            f"/api/profiles/{profile['id']}/tasks", json={"title": "WS task"}
        )

        with client.websocket_connect("/ws") as websocket:
            websocket.receive_json()
            websocket.send_json({
                "type": "start_listening",
                "task_list_id": "11111111-1111-1111-1111-111111111111",
                "language": "pl",
                "profile_id": profile["id"],
            })
            status = websocket.receive_json()
            assert status["listening"] is True
            assert status["profile_id"] == profile["id"]
            assert status["active_tasks"] == 1

            websocket.send_json({
                "type": "start_listening",
                "task_list_id": "11111111-1111-1111-1111-111111111111",
                "profile_id": "not-a-uuid",
            })
            error = websocket.receive_json()
            assert error["code"] == "INVALID_PROFILE_ID"

            websocket.send_json({
                "type": "start_listening",
                "task_list_id": "11111111-1111-1111-1111-111111111111",
                "profile_id": "00000000-0000-0000-0000-000000000000",
            })
            error = websocket.receive_json()
            assert error["code"] == "PROFILE_NOT_FOUND"


def test_create_task_endpoint_accepts_profile_id() -> None:
    """The UI adds tasks via POST /api/tasks with profile_id, not the nested route."""
    with TestClient(app) as client:
        default_id = _profiles(client)[0]["id"]
        profile = client.post(
            "/api/profiles", json={"name": "Endpoint"}
        ).json()

        created = client.post(
            "/api/tasks",
            json={"title": "Via endpoint", "profile_id": profile["id"]},
        )
        assert created.status_code == 201

        scoped = client.get(
            f"/api/profiles/{profile['id']}/tasks"
        ).json()["tasks"]
        assert [task["title"] for task in scoped] == ["Via endpoint"]

        default_tasks = client.get(
            "/api/tasks", params={"profile_id": default_id}
        ).json()["tasks"]
        assert default_tasks == []

        fallback = client.post("/api/tasks", json={"title": "Fallback"})
        assert fallback.status_code == 201
        default_tasks = client.get(
            "/api/tasks", params={"profile_id": default_id}
        ).json()["tasks"]
        assert [task["title"] for task in default_tasks] == ["Fallback"]
