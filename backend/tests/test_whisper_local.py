"""Local faster-whisper transcription tests (model is faked)."""

from __future__ import annotations

import asyncio
import math

from config import Settings
from services.whisper_service import WhisperService


class _Segment:
    start = 0.0
    end = 1.0
    text = " dzien dobry"
    avg_logprob = -0.1


class _Info:
    language = "pl"
    duration = 1.0


class _FakeModel:
    def transcribe(self, _path: str, language: str, beam_size: int, vad_filter: bool):
        assert language == "pl"
        assert beam_size == 5
        assert vad_filter is True
        return iter([_Segment()]), _Info()


def test_local_transcription_returns_text_and_confidence(monkeypatch) -> None:
    settings = Settings(
        whisper_provider="faster-whisper",
        faster_whisper_model="tiny",
        openai_api_key="unused",
    )
    service = WhisperService(settings)
    monkeypatch.setattr(service, "_get_local_model", lambda: _FakeModel())

    result = asyncio.run(
        service.transcribe_audio_bytes(b"RIFF....", mime_type="audio/wav")
    )

    assert result.text == "dzien dobry"
    assert result.language == "pl"
    assert math.isclose(result.confidence, math.exp(-0.1), rel_tol=1e-9)
    assert result.duration == 1.0
    assert result.segments == ((0.0, 1.0, " dzien dobry"),)
