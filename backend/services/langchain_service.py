"""LangChain service - end-to-end LLM orchestration.

This module implements the full LangChain pipeline:
1. Takes transcription text + list of active tasks
2. Uses a structured prompt to analyze which tasks were addressed
3. For each completed task, generates a summary and detailed response
4. Returns structured results for WebSocket broadcasting

Supports OpenAI and Ollama as LLM providers with runtime switching.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from typing import Any, Optional

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.output_parsers import JsonOutputParser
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


# ---------------------------------------------------------------------------
# LangChain Service
# ---------------------------------------------------------------------------


class LangChainService:
    """End-to-end LangChain service for task analysis.

    Manages LLM provider switching and prompt execution.
    """

    def __init__(self, settings: Optional[Settings] = None) -> None:
        """Initialize LangChain service.

        Args:
            settings: Application settings (uses global config if None)
        """
        self._settings = settings or get_settings()
        self._llm = None
        self._current_provider = None
        self._parser = JsonOutputParser()

        logger.info(
            "LangChainService initialized",
            extra={"provider": self._settings.llm_provider},
        )

    def _get_llm(self):
        """Get or create the LLM instance. Recreates if provider changed."""
        provider = self._settings.llm_provider
        if self._llm is not None and self._current_provider == provider:
            return self._llm

        if provider == "openai":
            from langchain_openai import ChatOpenAI

            self._llm = ChatOpenAI(
                model=self._settings.openai_model,
                api_key=self._settings.openai_api_key,
                temperature=0.3,
                max_tokens=2000,
            )
        elif provider == "ollama":
            from langchain_ollama import ChatOllama

            self._llm = ChatOllama(
                model=self._settings.ollama_model,
                base_url=self._settings.ollama_base_url,
                temperature=0.3,
            )
        else:
            raise ValueError(f"Unknown LLM provider: {provider}")

        self._current_provider = provider
        logger.info(
            "LLM provider initialized",
            extra={"provider": provider, "model": self._get_model_name()},
        )
        return self._llm

    def _get_model_name(self) -> str:
        """Get the current model name based on provider."""
        if self._settings.llm_provider == "openai":
            return self._settings.openai_model
        return self._settings.ollama_model

    def switch_provider(self, provider: str, model: Optional[str] = None) -> None:
        """Switch the LLM provider at runtime.

        Args:
            provider: "openai" or "ollama"
            model: Optional model name override

        Raises:
            ValueError: If provider is not supported
        """
        if provider not in ("openai", "ollama"):
            raise ValueError(f"Unsupported provider: {provider}")

        self._settings.llm_provider = provider  # type: ignore
        if model:
            if provider == "openai":
                self._settings.openai_model = model  # type: ignore
            else:
                self._settings.ollama_model = model  # type: ignore

        # Force LLM recreation on next call
        self._llm = None
        self._current_provider = None

        logger.info(
            "LLM provider switched",
            extra={"provider": provider, "model": model},
        )

    async def analyze_transcription(
        self,
        transcription: str,
        tasks: list[dict[str, Any]],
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
        prompt = ChatPromptTemplate.from_messages([
            ("system", ANALYSIS_SYSTEM_PROMPT),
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
            logger.error(f"LLM analysis failed: {e}")
            raise RuntimeError(f"LLM analysis failed: {e}") from e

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
