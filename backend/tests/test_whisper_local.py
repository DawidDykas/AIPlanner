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
    def __init__(self, expected_language: str) -> None:
        self.expected_language = expected_language
        self.seen_language: str | None = None

    def transcribe(self, _path: str, language: str, beam_size: int, vad_filter: bool):
        self.seen_language = language
        assert language == self.expected_language
        assert beam_size == 5
        assert vad_filter is True
        return iter([_Segment()]), _Info()


def _service(monkeypatch, expected_language: str) -> tuple[WhisperService, _FakeModel]:
    settings = Settings(
        whisper_provider="faster-whisper",
        faster_whisper_model="tiny",
        openai_api_key="unused",
    )
    service = WhisperService(settings)
    model = _FakeModel(expected_language)
    monkeypatch.setattr(service, "_get_local_model", lambda: model)
    return service, model


def test_local_transcription_returns_text_and_confidence(monkeypatch) -> None:
    service, model = _service(monkeypatch, "pl")

    result = asyncio.run(
        service.transcribe_audio_bytes(b"RIFF....", mime_type="audio/wav")
    )

    assert result.text == "dzien dobry"
    assert result.language == "pl"
    assert math.isclose(result.confidence, math.exp(-0.1), rel_tol=1e-9)
    assert result.duration == 1.0
    assert result.segments == ((0.0, 1.0, " dzien dobry"),)
    assert model.seen_language == "pl"


def test_local_transcription_forces_requested_language(monkeypatch) -> None:
    service, model = _service(monkeypatch, "en")

    asyncio.run(
        service.transcribe_base64(
            "UklGRg==", mime_type="audio/webm", language="en"
        )
    )

    assert model.seen_language == "en"
