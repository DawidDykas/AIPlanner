"""Pytest configuration.

Environment must be prepared *before* the application package is imported,
because ``get_settings`` is cached and ``Settings`` reads the environment at
instantiation time.
"""

from __future__ import annotations

import os
import sqlite3
import tempfile
from pathlib import Path

import pytest

# Isolate tests from any real database / provider configuration.
_TEST_DB = Path(tempfile.gettempdir()) / "aiplanner_pytest.db"
_TEST_DB.unlink(missing_ok=True)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_TEST_DB}"
# Dummy keys let the app pass startup validation; providers are faked in tests.
os.environ.setdefault("OPENAI_API_KEY", "test-key")
os.environ.setdefault("OPENCODE_API_KEY", "test-opencode")
os.environ.setdefault("LLM_PROVIDER", "openai")
os.environ.setdefault("WHISPER_PROVIDER", "faster-whisper")


@pytest.fixture(autouse=True)
def _clean_tasks_table() -> None:
    """Give every test a clean tasks table (tests share one SQLite file)."""
    if _TEST_DB.exists():
        connection = sqlite3.connect(_TEST_DB)
        try:
            connection.execute("DELETE FROM profile_tasks")
            connection.execute("DELETE FROM task_profiles")
            connection.execute("DELETE FROM tasks")
            connection.commit()
        except sqlite3.OperationalError:
            # Table does not exist yet (first run before lifespan).
            pass
        finally:
            connection.close()
