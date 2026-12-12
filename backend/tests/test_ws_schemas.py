"""Pydantic WebSocket protocol schemas."""

from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError

from schemas.websocket import WSStartListening, WSTaskUpdate


def test_start_listening_sets_message_type() -> None:
    message = WSStartListening(task_list_id=str(uuid.uuid4()))
    assert message.type == "start_listening"
    assert message.language == "pl"


def test_start_listening_rejects_unknown_language() -> None:
    with pytest.raises(ValidationError):
        WSStartListening(task_list_id=str(uuid.uuid4()), language="de")


def test_start_listening_rejects_non_uuid_task_list_id() -> None:
    with pytest.raises(ValidationError):
        WSStartListening(task_list_id="default-list")


def test_task_update_matches_runtime_payload() -> None:
    task_id = str(uuid.uuid4())
    message = WSTaskUpdate(
        task_id=task_id,
        title="Omów architekturę",
        status="completed",
        summary="ok",
        confidence=0.9,
        timestamp=5.0,
    )
    assert message.title == "Omów architekturę"
    assert message.model_dump()["type"] == "task_update"


def test_task_update_rejects_unknown_status() -> None:
    with pytest.raises(ValidationError):
        WSTaskUpdate(task_id=str(uuid.uuid4()), status="done")
