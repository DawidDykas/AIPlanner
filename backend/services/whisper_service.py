"""Whisper transcription service.

Transcription runs locally by default (faster-whisper on CPU/GPU). The OpenAI
Whisper API remains available as an optional backend via WHISPER_PROVIDER.
"""

from __future__ import annotations

import asyncio
import base64
import logging
import math
import tempfile
from dataclasses import dataclass
from pathlib import Path

from config import Settings, get_settings

logger = logging.getLogger(__name__)

# Map MIME types to a file extension the backends understand.
_EXT_MAP = {
    "audio/webm": ".webm",
    "audio/wav": ".wav",
    "audio/mp3": ".mp3",
    "audio/m4a": ".m4a",
    "audio/ogg": ".ogg",
    "audio/flac": ".flac",
}

# Decoder errors raised for chunks that contain no decodable audio (e.g. a
# silent segment or a header-only blob). They mean "nothing was said", not a
# server failure, so they must not surface as PROCESSING_FAILED.
_EMPTY_AUDIO_MARKERS = ("end of file", "invalid data found", "invalid data")


def _is_empty_audio_error(exc: Exception) -> bool:
    """Whether the decoder failed because the chunk had no audio frames."""
    if type(exc).__name__ in {"EOFError", "InvalidDataError"}:
        return True
    message = str(exc).lower()
    return any(marker in message for marker in _EMPTY_AUDIO_MARKERS)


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
    """Unified interface for audio transcription via Whisper."""

    def __init__(self, settings: Settings | None = None) -> None:
        """Initialize the service with the configured backend.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        self._provider = self._settings.whisper_provider
        self._local_model = None
        self._openai_client = None

        logger.info(
            "WhisperService initialized",
            extra={
                "provider": self._provider,
                "model": (
                    self._settings.faster_whisper_model
                    if self._provider == "faster-whisper"
                    else self._settings.openai_whisper_model
                ),
            },
        )

    async def transcribe_audio_bytes(
        self,
        audio_data: bytes,
        *,
        mime_type: str = "audio/webm",
        language: str = "pl",
    ) -> TranscriptionResult:
        """Transcribe raw audio bytes.

        Args:
            audio_data: Raw audio bytes (any format supported by Whisper)
            mime_type: MIME type hint (audio/webm, audio/wav, audio/mp3, etc.)
            language: Forced transcription language (ISO-639-1, e.g. pl/en)

        Returns:
            TranscriptionResult with text, language, confidence, duration

        Raises:
            RuntimeError: If transcription fails
            ValueError: If audio_data is empty or the provider is unknown
        """
        if not audio_data:
            raise ValueError("Audio data cannot be empty")

        if self._provider == "faster-whisper":
            return await self._transcribe_faster_whisper(audio_data, mime_type, language)
        if self._provider == "openai":
            return await self._transcribe_openai(audio_data, mime_type, language)
        raise ValueError(f"Unknown Whisper provider: {self._provider}")

    async def transcribe_base64(
        self,
        audio_b64: str,
        *,
        mime_type: str = "audio/webm",
        language: str = "pl",
    ) -> TranscriptionResult:
        """Transcribe base64-encoded audio data.

        Args:
            audio_b64: Base64-encoded audio string
            mime_type: MIME type hint
            language: Forced transcription language (ISO-639-1, e.g. pl/en)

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

        return await self.transcribe_audio_bytes(
            audio_bytes, mime_type=mime_type, language=language
        )

    # ------------------------------------------------------------------
    # Local faster-whisper
    # ------------------------------------------------------------------

    def _get_local_model(self):
        """Lazy-load the faster-whisper model (heavy import + weights)."""
        if self._local_model is None:
            from faster_whisper import WhisperModel

            logger.info(
                "Loading faster-whisper model",
                extra={
                    "model": self._settings.faster_whisper_model,
                    "device": self._settings.faster_whisper_device,
                },
            )
            self._local_model = WhisperModel(
                self._settings.faster_whisper_model,
                device=self._settings.faster_whisper_device,
                compute_type=self._settings.faster_whisper_compute_type,
            )
        return self._local_model

    async def _transcribe_faster_whisper(
        self,
        audio_data: bytes,
        mime_type: str,
        language: str,
    ) -> TranscriptionResult:
        """Transcribe locally with faster-whisper."""
        ext = _EXT_MAP.get(mime_type, ".webm")

        def _transcribe() -> TranscriptionResult:
            model = self._get_local_model()
            with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
                tmp.write(audio_data)
                tmp_path = tmp.name

            try:
                segments_iter, info = model.transcribe(
                    tmp_path,
                    language=language,
                    # Greedy decoding keeps turbo near real-time on CPU; quality
                    # on Polish is the same as beam=5 in our measurements.
                    beam_size=1,
                    vad_filter=True,
                )

                all_segments: list[tuple[float, float, str]] = []
                text_parts: list[str] = []
                logprobs: list[float] = []
                for segment in segments_iter:
                    all_segments.append((segment.start, segment.end, segment.text))
                    text_parts.append(segment.text.strip())
                    avg_logprob = getattr(segment, "avg_logprob", None)
                    if isinstance(avg_logprob, int | float):
                        logprobs.append(float(avg_logprob))

                confidence = 0.85
                if logprobs:
                    mean_logprob = sum(logprobs) / len(logprobs)
                    confidence = min(1.0, max(0.0, math.exp(mean_logprob)))

                return TranscriptionResult(
                    text=" ".join(text_parts),
                    language=info.language,
                    confidence=confidence,
                    duration=info.duration,
                    segments=tuple(all_segments),
                )
            finally:
                Path(tmp_path).unlink(missing_ok=True)

        try:
            result = await asyncio.to_thread(_transcribe)
        except Exception as e:
            if _is_empty_audio_error(e):
                logger.warning("Ignoring empty/undecodable audio chunk: %s", e)
                return TranscriptionResult(
                    text="",
                    language=language,
                    confidence=0.0,
                    duration=0.0,
                )
            logger.error("faster-whisper transcription failed: %s", e)
            raise RuntimeError(f"faster-whisper transcription failed: {e}") from e

        logger.info(
            "faster-whisper transcription complete",
            extra={
                "text_length": len(result.text),
                "language": result.language,
                "duration": result.duration,
                "segments_count": len(result.segments),
            },
        )
        return result

    # ------------------------------------------------------------------
    # OpenAI Whisper API
    # ------------------------------------------------------------------

    def _get_openai_client(self):
        """Return a reused AsyncOpenAI client (created lazily)."""
        if self._openai_client is None:
            from openai import AsyncOpenAI

            self._openai_client = AsyncOpenAI(api_key=self._settings.openai_api_key)
        return self._openai_client

    async def _transcribe_openai(
        self,
        audio_data: bytes,
        mime_type: str,
        language: str,
    ) -> TranscriptionResult:
        """Transcribe using the OpenAI Whisper API."""
        if not self._settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured.")

        ext = _EXT_MAP.get(mime_type, ".webm")
        client = self._get_openai_client()

        try:
            result = await client.audio.transcriptions.create(
                model=self._settings.openai_whisper_model,
                file=(f"audio{ext}", audio_data, mime_type),
                response_format="verbose_json",
                language=language,
            )

            segments: tuple[tuple[float, float, str], ...] = ()
            if hasattr(result, "segments") and result.segments:
                segments = tuple(
                    (segment.start, segment.end, segment.text) for segment in result.segments
                )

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
                language=getattr(result, "language", language),
                confidence=confidence,
                duration=duration,
                segments=segments,
            )
        except Exception as e:
            logger.error("OpenAI transcription failed: %s", e)
            raise RuntimeError(f"OpenAI transcription failed: {e}") from e
