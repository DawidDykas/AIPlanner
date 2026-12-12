"""Pydantic WebSocket protocol schemas."""

from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError

from schemas.websocket import WSStartListening


def test_start_listening_sets_message_type() -> None:
    message = WSStartListening(task_list_id=str(uuid.uuid4()))
    assert message.type == "start_listening"


def test_start_listening_rejects_non_uuid_task_list_id() -> None:
    with pytest.raises(ValidationError):
        WSStartListening(task_list_id="default-list")
