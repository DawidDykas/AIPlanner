"""Tests for the WebSocket ConnectionManager bookkeeping."""

from __future__ import annotations

import asyncio
import gc

from routers.websocket import ConnectionManager


def test_processing_lock_is_shared_per_task_list() -> None:
    manager = ConnectionManager()
    first = manager.get_processing_lock("session-1")
    second = manager.get_processing_lock("session-1")
    assert first is second


def test_processing_lock_is_released_when_unused() -> None:
    manager = ConnectionManager()
    lock = manager.get_processing_lock("session-2")
    assert "session-2" in manager._processing_locks

    del lock
    gc.collect()

    assert "session-2" not in manager._processing_locks


async def test_spawn_tracks_background_task_until_done() -> None:
    manager = ConnectionManager()
    finished = asyncio.Event()

    async def work() -> None:
        finished.set()

    manager.spawn(work())
    assert len(manager._background_tasks) == 1

    await finished.wait()
    for _ in range(10):
        if not manager._background_tasks:
            break
        await asyncio.sleep(0)

    assert not manager._background_tasks
