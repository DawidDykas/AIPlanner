"""Whisper transcription service.

Supports two providers:
- OpenAI Whisper API (cloud, requires API key)
- faster-whisper (local, runs on CPU/GPU)

Both accept raw audio bytes and return structured transcription results.
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import math
import tempfile
from dataclasses import dataclass
from pathlib import Path

from config import Settings, get_settings

logger = logging.getLogger(__name__)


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
    """Unified interface for audio transcription via Whisper.

    Supports OpenAI API and faster-whisper backends.
    All public methods are async for non-blocking operation.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        """Initialize Whisper service with the configured provider.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        self._provider = self._settings.whisper_provider
        self._faster_whisper_model = None

        logger.info(
            "WhisperService initialized",
            extra={"provider": self._provider},
        )

    def _get_faster_whisper_model(self):
        """Lazy-load faster-whisper model (heavy import)."""
        if self._faster_whisper_model is None:
            from faster_whisper import WhisperModel

            model_size = self._settings.faster_whisper_model
            device = self._settings.faster_whisper_device
            logger.info(
                "Loading faster-whisper model",
                extra={"model": model_size, "device": device},
            )
            self._faster_whisper_model = WhisperModel(
                model_size,
                device=device,
            )
        return self._faster_whisper_model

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

        if self._provider == "openai":
            return await self._transcribe_openai(audio_data, mime_type)
        elif self._provider == "faster-whisper":
            return await self._transcribe_faster_whisper(audio_data, mime_type)
        else:
            raise ValueError(f"Unknown Whisper provider: {self._provider}")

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
        """Transcribe using OpenAI Whisper API.

        Args:
            audio_data: Raw audio bytes
            mime_type: MIME type for the file extension mapping

        Returns:
            TranscriptionResult
        """
        import openai

        # Map MIME type to file extension
        ext_map = {
            "audio/webm": ".webm",
            "audio/wav": ".wav",
            "audio/mp3": ".mp3",
            "audio/m4a": ".m4a",
            "audio/ogg": ".ogg",
            "audio/flac": ".flac",
        }
        ext = ext_map.get(mime_type, ".webm")

        # OpenAI requires a file-like object
        audio_file = io.BytesIO(audio_data)
        audio_file.name = f"audio{ext}"

        if not self._settings.openai_api_key:
            raise RuntimeError(
                "OpenAI API key not configured. "
                "Set OPENAI_API_KEY in .env or switch to WHISPER_PROVIDER=faster-whisper"
            )

        def _call_api() -> dict:
            """Synchronous OpenAI API call (runs in thread pool)."""
            client = openai.OpenAI(api_key=self._settings.openai_api_key)
            return client.audio.transcriptions.create(
                model=self._settings.openai_whisper_model,
                file=audio_file,
                response_format="verbose_json",
                language="pl",
            )

        try:
            result = await asyncio.to_thread(_call_api)

            # Parse segments from verbose_json response
            segments = ()
            if hasattr(result, "segments") and result.segments:
                segments = tuple(
                    (seg.start, seg.end, seg.text)
                    for seg in result.segments
                )

            # Calculate average confidence from segments
            confidence = 0.9  # Default for OpenAI (not always provided)
            if segments and hasattr(result.segments[0], "avg_logprob"):
                logprobs = [
                    getattr(seg, "avg_logprob", -1.0) for seg in result.segments
                ]
                avg_logprob = sum(logprobs) / len(logprobs) if logprobs else -1.0
                confidence = min(1.0, max(0.0, math.exp(avg_logprob)))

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

    async def _transcribe_faster_whisper(
        self,
        audio_data: bytes,
        mime_type: str,
    ) -> TranscriptionResult:
        """Transcribe using faster-whisper (local model).

        Args:
            audio_data: Raw audio bytes
            mime_type: MIME type for temp file extension

        Returns:
            TranscriptionResult
        """
        ext_map = {
            "audio/webm": ".webm",
            "audio/wav": ".wav",
            "audio/mp3": ".mp3",
            "audio/m4a": ".m4a",
        }
        ext = ext_map.get(mime_type, ".webm")

        def _transcribe() -> tuple[str, str, float, float, list]:
            """Synchronous transcription (runs in thread pool)."""
            model = self._get_faster_whisper_model()

            # Write to temp file (faster-whisper needs a file path)
            with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
                tmp.write(audio_data)
                tmp_path = tmp.name

            try:
                segments_iter, info = model.transcribe(
                    tmp_path,
                    language="pl",
                    beam_size=5,
                    vad_filter=True,
                )

                all_segments = []
                full_text_parts = []
                logprobs: list[float] = []
                for segment in segments_iter:
                    all_segments.append(
                        (segment.start, segment.end, segment.text)
                    )
                    full_text_parts.append(segment.text.strip())
                    avg_logprob = getattr(segment, "avg_logprob", None)
                    if isinstance(avg_logprob, int | float):
                        logprobs.append(float(avg_logprob))

                full_text = " ".join(full_text_parts)
                language = info.language
                duration = info.duration

                # Derive confidence from the mean segment log-probability.
                confidence = 0.85
                if logprobs:
                    mean_logprob = sum(logprobs) / len(logprobs)
                    confidence = min(1.0, max(0.0, math.exp(mean_logprob)))

                return full_text, language, confidence, duration, all_segments

            finally:
                Path(tmp_path).unlink(missing_ok=True)

        try:
            text, language, confidence, duration, raw_segments = (
                await asyncio.to_thread(_transcribe)
            )

            segments = tuple(
                (start, end, text) for start, end, text in raw_segments
            )

            logger.info(
                "faster-whisper transcription complete",
                extra={
                    "text_length": len(text),
                    "language": language,
                    "duration": duration,
                    "segments_count": len(segments),
                },
            )

            return TranscriptionResult(
                text=text,
                language=language,
                confidence=confidence,
                duration=duration,
                segments=segments,
            )

        except Exception as e:
            logger.error(f"faster-whisper transcription failed: {e}")
            raise RuntimeError(f"faster-whisper transcription failed: {e}") from e
