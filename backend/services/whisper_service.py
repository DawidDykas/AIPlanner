"""Whisper transcription service (OpenAI API).

Accepts raw audio bytes (or base64) and returns a structured transcription
result using the OpenAI Whisper API.
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import math
from dataclasses import dataclass

from config import Settings, get_settings

logger = logging.getLogger(__name__)

# Map MIME types to the file extension the API expects.
_EXT_MAP = {
    "audio/webm": ".webm",
    "audio/wav": ".wav",
    "audio/mp3": ".mp3",
    "audio/m4a": ".m4a",
    "audio/ogg": ".ogg",
    "audio/flac": ".flac",
}


@dataclass(frozen=True)
class TranscriptionResult:
    """Result from Whisper transcription.

    Attributes:
        text: Full transcribed text
        language: Detected language code (e.g., "pl", "en")
        confidence: Average confidence score (0.0-1.0)
        duration: Audio duration in seconds
        segments: List of (start, end, text) tuples for word-level timing
    """

    text: str
    language: str
    confidence: float
    duration: float
    segments: tuple[tuple[float, float, str], ...] = ()


class WhisperService:
    """Transcribe audio via the OpenAI Whisper API."""

    def __init__(self, settings: Settings | None = None) -> None:
        """Initialize the Whisper service.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        logger.info(
            "WhisperService initialized",
            extra={"model": self._settings.openai_whisper_model},
        )

    async def transcribe_audio_bytes(
        self,
        audio_data: bytes,
        *,
        mime_type: str = "audio/webm",
    ) -> TranscriptionResult:
        """Transcribe raw audio bytes.

        Args:
            audio_data: Raw audio bytes (any format supported by Whisper)
            mime_type: MIME type hint (audio/webm, audio/wav, audio/mp3, etc.)

        Returns:
            TranscriptionResult with text, language, confidence, duration

        Raises:
            RuntimeError: If transcription fails
            ValueError: If audio_data is empty
        """
        if not audio_data:
            raise ValueError("Audio data cannot be empty")
        return await self._transcribe_openai(audio_data, mime_type)

    async def transcribe_base64(
        self,
        audio_b64: str,
        *,
        mime_type: str = "audio/webm",
    ) -> TranscriptionResult:
        """Transcribe base64-encoded audio data.

        Args:
            audio_b64: Base64-encoded audio string
            mime_type: MIME type hint

        Returns:
            TranscriptionResult

        Raises:
            ValueError: If base64 data is invalid or empty
            RuntimeError: If transcription fails
        """
        try:
            audio_bytes = base64.b64decode(audio_b64)
        except Exception as e:
            raise ValueError(f"Invalid base64 audio data: {e}") from e

        return await self.transcribe_audio_bytes(audio_bytes, mime_type=mime_type)

    async def _transcribe_openai(
        self,
        audio_data: bytes,
        mime_type: str,
    ) -> TranscriptionResult:
        """Transcribe using the OpenAI Whisper API."""
        import openai

        if not self._settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured.")

        ext = _EXT_MAP.get(mime_type, ".webm")
        audio_file = io.BytesIO(audio_data)
        audio_file.name = f"audio{ext}"

        def _call_api() -> dict:
            """Synchronous OpenAI API call (runs in a thread pool)."""
            client = openai.OpenAI(api_key=self._settings.openai_api_key)
            return client.audio.transcriptions.create(
                model=self._settings.openai_whisper_model,
                file=audio_file,
                response_format="verbose_json",
                language="pl",
            )

        try:
            result = await asyncio.to_thread(_call_api)

            segments: tuple[tuple[float, float, str], ...] = ()
            if hasattr(result, "segments") and result.segments:
                segments = tuple(
                    (segment.start, segment.end, segment.text) for segment in result.segments
                )

            # Derive confidence from the mean segment log-probability.
            confidence = 0.9
            if segments and hasattr(result.segments[0], "avg_logprob"):
                logprobs = [getattr(seg, "avg_logprob", -1.0) for seg in result.segments]
                mean_logprob = sum(logprobs) / len(logprobs) if logprobs else -1.0
                confidence = min(1.0, max(0.0, math.exp(mean_logprob)))

            duration = getattr(result, "duration", 0.0)

            logger.info(
                "OpenAI transcription complete",
                extra={
                    "text_length": len(result.text),
                    "language": getattr(result, "language", "unknown"),
                    "duration": duration,
                },
            )

            return TranscriptionResult(
                text=result.text.strip(),
                language=getattr(result, "language", "pl"),
                confidence=confidence,
                duration=duration,
                segments=segments,
            )

        except Exception as e:
            logger.error(f"OpenAI transcription failed: {e}")
            raise RuntimeError(f"OpenAI transcription failed: {e}") from e
