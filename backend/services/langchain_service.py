"""LangChain service - end-to-end LLM orchestration.

This module implements the full LangChain pipeline:
1. Takes transcription text + list of active tasks
2. Uses a structured prompt to analyze which tasks were addressed
3. For each completed task, generates a summary and detailed response
4. Returns structured results for WebSocket broadcasting

Supports OpenAI and OpenCode inference with runtime provider/model switching.
The active provider and model live on the service; Settings stay immutable.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any, Literal
from uuid import uuid4

from langchain_core.prompts import ChatPromptTemplate

from config import Settings, get_settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Data types
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class TaskAnalysisResult:
    """Result of analyzing a single task against transcription.

    Attributes:
        task_id: UUID of the analyzed task
        task_title: Original task title
        completed: Whether the task was addressed/completed
        summary: Short summary (1-2 sentences)
        llm_response: Detailed LLM response
        confidence: Confidence score (0.0-1.0)
    """

    task_id: str
    task_title: str
    completed: bool
    summary: str
    llm_response: str
    confidence: float


@dataclass(frozen=True)
class AnalysisResult:
    """Complete analysis result for a transcription chunk.

    Attributes:
        transcript: The input transcription text
        results: List of per-task analysis results
        overall_confidence: Average confidence across all tasks
        raw_llm_output: Raw LLM response for debugging
    """

    transcript: str
    results: tuple[TaskAnalysisResult, ...]
    overall_confidence: float
    raw_llm_output: str = ""


# ---------------------------------------------------------------------------
# Prompt templates
# ---------------------------------------------------------------------------

ANALYSIS_SYSTEM_PROMPT = """\
You are an AI assistant that analyzes a conversation transcript and determines \
which topics/tasks from a provided list have been addressed or completed.

Your task:
1. Read the transcription text carefully
2. Compare it against each task in the provided list
3. For each task, determine if it was discussed or completed
4. Return a JSON response with your analysis

Rules:
- A task is "completed" if the speaker discussed the topic sufficiently
- A task is "not completed" if the topic was barely mentioned or not at all
- Provide a confidence score (0.0 to 1.0) for each assessment
- Generate a concise summary for completed tasks
- Be strict: partial mentions should have low confidence
- Respond in the SAME LANGUAGE as the transcription
"""

ANALYSIS_USER_PROMPT = """\
## Transcription

{transcription}

## Task List

{task_list}

## Required Output Format

Return a JSON object with this EXACT structure:
```json
{{
  "tasks": [
    {{
      "task_id": "string",
      "task_title": "string",
      "completed": true/false,
      "summary": "short 1-2 sentence summary if completed",
      "llm_response": "detailed analysis of what was discussed",
      "confidence": 0.0-1.0
    }}
  ]
}}
```

Analyze each task and return your response as valid JSON only.\
"""

SUMMARY_SYSTEM_PROMPT = """\
You are a meticulous meeting summarizer. You turn a raw session transcript and \
a list of tracked tasks into a clear, well-structured written report.

Rules:
- Base every statement on the transcript and the task list; do not invent facts.
- If the transcript is empty, summarize the progress implied by the task list.
- Use short paragraphs, concrete wording and no filler.
- Title should read like a report title, not a chat message.
"""

SUMMARY_USER_PROMPT = """\
## Transcript

{transcription}

## Tracked tasks

{task_list}

## Required Output Format

Return a JSON object with this EXACT structure:
```json
{{
  "title": "short report title",
  "overview": "2-4 sentence overview of the session",
  "key_points": ["most important point", "..."],
  "completed": [{{"task": "task title", "outcome": "what was concluded"}}],
  "open_items": ["what still needs to be done", "..."],
  "closing": "one or two sentence closing statement"
}}
```

Return valid JSON only."""

LANGUAGE_NAMES = {"pl": "Polish", "en": "English"}


def language_instruction(language: str) -> str:
    """Return the system-prompt directive for the requested output language."""
    name = LANGUAGE_NAMES.get(language)
    if name is None:
        return "Respond in the same language as the transcription."
    return (
        f"Write every summary and llm_response in {name}, "
        f"regardless of the language of the task titles."
    )


# ---------------------------------------------------------------------------
# LangChain Service
# ---------------------------------------------------------------------------


class LangChainService:
    """End-to-end LangChain service for task analysis.

    Manages LLM provider switching and prompt execution.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        """Initialize LangChain service.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        self._provider: Literal["openai", "opencode"] = self._settings.llm_provider
        self._model: str = self._settings.llm_model
        # Stable per-process conversation id for OpenCode Go request routing.
        self._session_id = str(uuid4())
        self._llm = None
        self._cache_key: tuple[str, str, str] | None = None

        logger.info(
            "LangChainService initialized",
            extra={"provider": self._provider, "model": self._model},
        )

    @property
    def provider(self) -> Literal["openai", "opencode"]:
        """Active LLM provider."""
        return self._provider

    @property
    def model(self) -> str:
        """Active chat model."""
        return self._model

    def _get_llm(self):
        """Get or create the chat model for the active provider."""
        provider = self._provider
        model = self._model
        cache_key = (provider, model, self._settings.opencode_base_url)
        if self._llm is not None and self._cache_key == cache_key:
            return self._llm

        from langchain_openai import ChatOpenAI

        if provider == "opencode":
            self._llm = ChatOpenAI(
                model=model,
                api_key=self._settings.opencode_api_key,
                base_url=self._settings.opencode_base_url,
                temperature=0.3,
                max_tokens=2000,
                default_headers={
                    "x-opencode-session": self._session_id,
                    "User-Agent": "aiplanner/0.1",
                },
            )
        else:
            self._llm = ChatOpenAI(
                model=model,
                api_key=self._settings.openai_api_key,
                temperature=0.3,
                max_tokens=2000,
            )

        self._cache_key = cache_key
        logger.info("LLM initialized", extra={"provider": provider, "model": model})
        return self._llm

    def update_model(self, model: str) -> None:
        """Set the model for the active provider and force recreation."""
        if not model.strip():
            raise ValueError("Model name cannot be empty")

        self._model = model
        self._llm = None
        self._cache_key = None
        logger.info(
            "LLM model updated",
            extra={"provider": self._provider, "model": model},
        )

    def switch_provider(self, provider: str) -> None:
        """Switch the LLM provider and reset to that provider's default model.

        Raises:
            ValueError: If the provider is not supported.
        """
        if provider not in ("openai", "opencode"):
            raise ValueError(f"Unsupported LLM provider: {provider}")

        self._provider = "opencode" if provider == "opencode" else "openai"
        self._model = (
            self._settings.opencode_model
            if self._provider == "opencode"
            else self._settings.openai_model
        )
        self._llm = None
        self._cache_key = None
        logger.info(
            "LLM provider switched",
            extra={"provider": self._provider, "model": self._model},
        )

    async def analyze_transcription(
        self,
        transcription: str,
        tasks: list[dict[str, Any]],
        *,
        language: str = "pl",
    ) -> AnalysisResult:
        """Analyze a transcription against a list of tasks using LangChain.

        This is the main E2E pipeline method. It:
        1. Formats the task list for the prompt
        2. Sends transcription + tasks to LLM via LangChain
        3. Parses the structured JSON response
        4. Returns typed AnalysisResult

        Args:
            transcription: The transcribed text from Whisper
            tasks: List of dicts with 'id', 'title', 'description', 'status'
                   Only pending/in_progress tasks should be passed

        Returns:
            AnalysisResult with per-task analysis

        Raises:
            RuntimeError: If LLM call fails
            ValueError: If transcription is empty or no tasks provided
        """
        if not transcription.strip():
            raise ValueError("Transcription cannot be empty")
        if not tasks:
            raise ValueError("At least one task is required for analysis")

        logger.info(
            "Starting transcription analysis",
            extra={
                "transcription_length": len(transcription),
                "task_count": len(tasks),
                "language": language,
            },
        )

        # Format task list for prompt
        task_list_str = "\n".join(
            f"- ID: {t['id']}\n"
            f"  Title: {t['title']}\n"
            f"  Description: {t.get('description', 'N/A')}\n"
            f"  Status: {t.get('status', 'pending')}"
            for t in tasks
        )

        # Build LangChain prompt
        system_prompt = f"{ANALYSIS_SYSTEM_PROMPT}\n{language_instruction(language)}"
        prompt = ChatPromptTemplate.from_messages([
            ("system", system_prompt),
            ("human", ANALYSIS_USER_PROMPT),
        ])

        llm = self._get_llm()
        chain = prompt | llm

        try:
            response = await chain.ainvoke({
                "transcription": transcription,
                "task_list": task_list_str,
            })

            # Extract content from LangChain response
            raw_output = response.content if hasattr(response, "content") else str(response)

            # Parse JSON from response
            parsed = self._parse_llm_response(raw_output)

            # Build typed results
            result_tasks = []
            for task_analysis in parsed.get("tasks", []):
                result_tasks.append(
                    TaskAnalysisResult(
                        task_id=str(task_analysis.get("task_id", "")),
                        task_title=str(task_analysis.get("task_title", "")),
                        completed=bool(task_analysis.get("completed", False)),
                        summary=str(task_analysis.get("summary", "")),
                        llm_response=str(task_analysis.get("llm_response", "")),
                        confidence=float(task_analysis.get("confidence", 0.0)),
                    )
                )

            # Calculate overall confidence
            confidences = [r.confidence for r in result_tasks if r.completed]
            overall = sum(confidences) / len(confidences) if confidences else 0.0

            result = AnalysisResult(
                transcript=transcription,
                results=tuple(result_tasks),
                overall_confidence=overall,
                raw_llm_output=raw_output,
            )

            logger.info(
                "Analysis complete",
                extra={
                    "completed_tasks": sum(1 for r in result_tasks if r.completed),
                    "total_tasks": len(result_tasks),
                    "overall_confidence": overall,
                },
            )

            return result

        except Exception as e:
            logger.error("LLM analysis failed: %s", e)
            raise RuntimeError(f"LLM analysis failed: {e}") from e

    async def generate_summary(
        self,
        transcription: str,
        tasks: list[dict[str, Any]],
        *,
        language: str = "pl",
    ) -> dict[str, Any]:
        """Turn a transcript and task list into a structured report summary.

        Args:
            transcription: Raw session transcript (may be empty).
            tasks: Dicts with ``title``, ``status`` and optional
                ``summary``/``description``.
            language: Output language (pl/en).

        Returns:
            Parsed JSON object with title, overview, key_points, completed,
            open_items and closing.

        Raises:
            ValueError: If there is nothing to summarise.
            RuntimeError: If the LLM call or JSON parsing fails.
        """
        if not transcription.strip() and not tasks:
            raise ValueError("Nothing to summarise")

        task_list_str = (
            "\n".join(
                f"- {task.get('title', '')} [{task.get('status', 'pending')}]"
                + (
                    f"\n  summary: {task['summary']}"
                    if task.get("summary")
                    else ""
                )
                + (
                    f"\n  description: {task['description']}"
                    if task.get("description")
                    else ""
                )
                for task in tasks
            )
            or "(no tracked tasks)"
        )

        system_prompt = f"{SUMMARY_SYSTEM_PROMPT}\n{language_instruction(language)}"
        prompt = ChatPromptTemplate.from_messages([
            ("system", system_prompt),
            ("human", SUMMARY_USER_PROMPT),
        ])

        llm = self._get_llm()
        chain = prompt | llm

        logger.info(
            "Generating session summary",
            extra={
                "transcript_length": len(transcription),
                "task_count": len(tasks),
                "language": language,
            },
        )

        try:
            response = await chain.ainvoke({
                "transcription": transcription.strip() or "(empty transcript)",
                "task_list": task_list_str,
            })
            raw_output = (
                response.content if hasattr(response, "content") else str(response)
            )
            return self._parse_llm_response(raw_output)
        except Exception as e:
            logger.error("LLM summary failed: %s", e)
            raise RuntimeError(f"LLM summary failed: {e}") from e

    def _parse_llm_response(self, raw_output: str) -> dict[str, Any]:
        """Parse JSON from LLM response, handling markdown code blocks.

        Args:
            raw_output: Raw LLM response string

        Returns:
            Parsed dictionary

        Raises:
            ValueError: If JSON cannot be parsed
        """
        # Strip markdown code blocks if present
        cleaned = raw_output.strip()
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        try:
            return json.loads(cleaned)
        except json.JSONDecodeError as e:
            logger.warning(
                "Failed to parse LLM JSON response, attempting extraction",
                extra={"raw_output": raw_output[:500]},
            )
            # Try to find JSON object in the response
            start = cleaned.find("{")
            end = cleaned.rfind("}") + 1
            if start != -1 and end > start:
                try:
                    return json.loads(cleaned[start:end])
                except json.JSONDecodeError:
                    pass

            raise ValueError(
                f"Could not parse LLM response as JSON: {e}"
            ) from e
