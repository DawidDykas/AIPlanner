"""Pytest configuration.

Environment must be prepared *before* the application package is imported,
because ``get_settings`` is cached and ``Settings`` reads the environment at
instantiation time.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

# Isolate tests from any real database / provider configuration.
_TEST_DB = Path(tempfile.gettempdir()) / "aiplanner_pytest.db"
_TEST_DB.unlink(missing_ok=True)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_TEST_DB}"
# Avoid touching network providers during tests; the health/smoke tests do not
# exercise transcription or LLM calls.
os.environ.setdefault("LLM_PROVIDER", "ollama")
os.environ.setdefault("WHISPER_PROVIDER", "faster-whisper")
