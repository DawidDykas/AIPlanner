"""Session summary report tests (LLM faked, PDF rendered for real)."""

from __future__ import annotations

import base64
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from main import app
from services import report_service
from services.task_analyzer import TaskAnalyzer

FAKE_SUMMARY: dict[str, Any] = {
    "title": "Architektura systemu",
    "overview": "Omówiono architekturę systemu i komunikację między usługami.",
    "key_points": ["Trzy mikroserwisy", "REST i WebSocket", "Wdrożenie w Dockerze"],
    "completed": [
        {"task": "Omów architekturę", "outcome": "Przedstawiono podział na serwisy."}
    ],
    "open_items": ["Pokaż demo"],
    "closing": "Sesja zakończona ustaleniami dotyczącymi wdrożenia.",
}


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        analyzer: TaskAnalyzer = app.state.analyzer

        async def fake_summary(
            transcription: str,
            tasks: list[dict],
            *,
            language: str = "pl",
        ) -> dict[str, Any]:
            _ = (transcription, tasks)
            assert language in {"pl", "en"}
            return FAKE_SUMMARY

        monkeypatch.setattr(analyzer._langchain, "generate_summary", fake_summary)
        yield test_client


def test_generate_summary_returns_pdf_and_text(client: TestClient) -> None:
    profile = client.post("/api/profiles", json={"name": "Sesja"}).json()
    client.post(
        f"/api/profiles/{profile['id']}/tasks",
        json={"title": "Omów architekturę"},
    )

    response = client.post(
        "/api/reports/summary",
        json={
            "language": "pl",
            "transcript": "Omówiliśmy architekturę i komunikację.",
            "profile_id": profile["id"],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Architektura systemu"
    assert body["key_points"] == FAKE_SUMMARY["key_points"]
    assert body["completed"][0]["task"] == "Omów architekturę"
    assert body["filename_base"].startswith("aiplanner-summary-")
    assert body["filename_base"].endswith("")

    pdf = base64.b64decode(body["pdf_base64"])
    assert pdf.startswith(b"%PDF-")
    assert len(pdf) > 5_000

    txt = body["txt"]
    assert "Architektura systemu" in txt
    assert "Omówiono architekturę" in txt
    assert "PODSUMOWANIE" in txt
    assert "Sesja zakończona" in txt


def test_empty_transcript_and_no_tasks_is_rejected(client: TestClient) -> None:
    response = client.post("/api/reports/summary", json={"transcript": ""})
    assert response.status_code == 400


def test_unknown_profile_is_not_found(client: TestClient) -> None:
    response = client.post(
        "/api/reports/summary",
        json={
            "transcript": "Treść",
            "profile_id": "00000000-0000-0000-0000-000000000000",
        },
    )
    assert response.status_code == 404


def test_invalid_language_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/reports/summary", json={"transcript": "Treść", "language": "de"}
    )
    assert response.status_code == 422


def test_english_report_labels() -> None:
    summary = report_service.normalize_summary(FAKE_SUMMARY)
    meta = report_service.ReportMeta(language="en", profile_name="Session")
    txt = report_service.build_text(summary, meta)
    assert "SUMMARY" in txt
    assert "KEY POINTS" in txt
    assert "COMPLETED TASKS" in txt
    assert "OPEN ITEMS" in txt


def test_normalize_summary_coerces_garbage() -> None:
    summary = report_service.normalize_summary(
        {
            "title": "",
            "overview": None,
            "key_points": "not-a-list",
            "completed": [{"task": "", "outcome": "x"}, "plain"],
            "open_items": [1, "", "ok"],
            "closing": None,
        }
    )
    assert summary["title"] == "Podsumowanie sesji"
    assert summary["overview"] == ""
    assert summary["key_points"] == []
    assert summary["completed"] == [{"task": "plain", "outcome": ""}]
    assert summary["open_items"] == ["1", "ok"]
    assert summary["closing"] == ""
