"""Styled PDF/text report generation for session summaries.

The LLM produces the content (see ``LangChainService.generate_summary``); this
module turns it into a printable A4 PDF and a matching plain-text file.

The PDF is deliberately light (white paper, violet accents) so it prints well
regardless of the app theme. A Unicode TTF is required for Polish diacritics;
Liberation Sans / DejaVu Sans are resolved from the system.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime
from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.flowables import Flowable

logger = logging.getLogger(__name__)

# --- Palette (Ink & Violet, print-friendly) -------------------------------
INK = colors.HexColor("#1B1020")
VIOLET = colors.HexColor("#7C3AED")
MUTED = colors.HexColor("#6B5B73")
LINE = colors.HexColor("#E3D9EC")
TINT = colors.HexColor("#F6F2FB")

# --- Unicode fonts --------------------------------------------------------
_FONT_CANDIDATES = {
    "regular": (
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ),
    "bold": (
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ),
    "italic": (
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
    ),
}

_FONT_FALLBACK = {
    "regular": "Helvetica",
    "bold": "Helvetica-Bold",
    "italic": "Helvetica-Oblique",
}

_FONTS: dict[str, str] | None = None

_LABELS = {
    "pl": {
        "kicker": "AI PLANNER · RAPORT SESJI",
        "overview": "Podsumowanie",
        "points": "Najważniejsze punkty",
        "completed": "Ukończone zadania",
        "open": "Pozostałe zadania",
        "closing": "Zamknięcie",
        "page": "Strona",
        "generated": "Wygenerowano",
        "profile": "Profil",
        "model": "Model",
        "tasks": "Zadania",
    },
    "en": {
        "kicker": "AI PLANNER · SESSION REPORT",
        "overview": "Summary",
        "points": "Key points",
        "completed": "Completed tasks",
        "open": "Open items",
        "closing": "Closing",
        "page": "Page",
        "generated": "Generated",
        "profile": "Profile",
        "model": "Model",
        "tasks": "Tasks",
    },
}


@dataclass(frozen=True)
class ReportMeta:
    """Session metadata rendered alongside the LLM summary."""

    language: str = "pl"
    profile_name: str = "Default"
    generated_at: datetime | None = None
    provider: str = ""
    model: str = ""
    transcript_chars: int = 0
    task_total: int = 0
    task_completed: int = 0


def _labels(language: str) -> dict[str, str]:
    return _LABELS.get(language, _LABELS["pl"])


def _resolve_fonts() -> dict[str, str]:
    """Register system TTF fonts once; fall back to built-ins if missing."""
    global _FONTS
    if _FONTS is not None:
        return _FONTS

    resolved: dict[str, str] = {}
    for role, candidates in _FONT_CANDIDATES.items():
        for path in candidates:
            try:
                name = f"AIPlanner-{role}"
                pdfmetrics.registerFont(TTFont(name, path))
                resolved[role] = name
                break
            except Exception:  # noqa: BLE001 - try the next candidate
                continue
        else:
            logger.warning(
                "Unicode font for %s not found; falling back to %s",
                role,
                _FONT_FALLBACK[role],
            )
            resolved[role] = _FONT_FALLBACK[role]

    _FONTS = resolved
    return resolved


def _as_text(value: Any, limit: int = 4000) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    return text[:limit]


def _as_list(value: Any, limit_items: int = 20, limit_len: int = 600) -> list[str]:
    if not isinstance(value, list):
        return []
    items: list[str] = []
    for item in value[:limit_items]:
        text = _as_text(item, limit_len)
        if text:
            items.append(text)
    return items


def _as_completed(value: Any) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return []
    items: list[dict[str, str]] = []
    for item in value[:30]:
        if isinstance(item, dict):
            task = _as_text(item.get("task"), 300)
            outcome = _as_text(item.get("outcome"), 1200)
        else:
            task, outcome = _as_text(item, 300), ""
        if task:
            items.append({"task": task, "outcome": outcome})
    return items


def normalize_summary(raw: dict[str, Any]) -> dict[str, Any]:
    """Coerce an arbitrary LLM JSON object into the report shape."""
    if not isinstance(raw, dict):
        raise ValueError("Summary response must be a JSON object")
    return {
        "title": _as_text(raw.get("title"), 200) or "Podsumowanie sesji",
        "overview": _as_text(raw.get("overview"), 4000),
        "key_points": _as_list(raw.get("key_points")),
        "completed": _as_completed(raw.get("completed")),
        "open_items": _as_list(raw.get("open_items")),
        "closing": _as_text(raw.get("closing"), 2000),
    }


def _meta_line(meta: ReportMeta) -> str:
    labels = _labels(meta.language)
    generated = meta.generated_at or datetime.now()
    parts = [
        f"{labels['profile']}: {meta.profile_name}",
        f"{labels['generated']}: {generated.strftime('%Y-%m-%d %H:%M')}",
        f"{labels['tasks']}: {meta.task_completed}/{meta.task_total}",
    ]
    if meta.model:
        parts.append(f"{labels['model']}: {meta.provider}/{meta.model}")
    return "  ·  ".join(parts)


def _styles() -> dict[str, ParagraphStyle]:
    fonts = _resolve_fonts()
    return {
        "kicker": ParagraphStyle(
            "ReportKicker",
            fontName=fonts["bold"],
            fontSize=8,
            leading=10,
            textColor=VIOLET,
            charSpace=1.4,
            spaceAfter=6,
        ),
        "title": ParagraphStyle(
            "ReportTitle",
            fontName=fonts["bold"],
            fontSize=24,
            leading=28,
            textColor=INK,
            spaceAfter=4,
        ),
        "meta": ParagraphStyle(
            "ReportMeta",
            fontName=fonts["regular"],
            fontSize=8.5,
            leading=12,
            textColor=MUTED,
        ),
        "section": ParagraphStyle(
            "ReportSection",
            fontName=fonts["bold"],
            fontSize=10,
            leading=13,
            textColor=VIOLET,
            charSpace=1.0,
            spaceBefore=16,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "ReportBody",
            fontName=fonts["regular"],
            fontSize=10.5,
            leading=15.5,
            textColor=INK,
            alignment=TA_LEFT,
            spaceAfter=6,
        ),
        "bullet": ParagraphStyle(
            "ReportBullet",
            fontName=fonts["regular"],
            bulletFontName=fonts["regular"],
            fontSize=10.5,
            leading=15.5,
            textColor=INK,
            leftIndent=14,
            bulletIndent=2,
            spaceAfter=3,
        ),
        "closing": ParagraphStyle(
            "ReportClosing",
            fontName=fonts["italic"],
            fontSize=10.5,
            leading=15.5,
            textColor=MUTED,
        ),
    }


class _HorizontalRule(Flowable):
    """Full-width hairline used between report sections."""

    def __init__(self, width: float) -> None:
        super().__init__()
        self.width = width
        self.height = 1

    def draw(self) -> None:  # pragma: no cover - visual only
        self.canv.setStrokeColor(LINE)
        self.canv.setLineWidth(0.6)
        self.canv.line(0, 0, self.width, 0)


def _section(label: str, style: ParagraphStyle, width: float) -> list[Flowable]:
    return [
        Paragraph(escape(label.upper()), style),
        _HorizontalRule(width),
    ]


def build_pdf(summary: dict[str, Any], meta: ReportMeta | None = None) -> bytes:
    """Render the summary as a styled A4 PDF."""
    meta = meta or ReportMeta()
    labels = _labels(meta.language)
    styles = _styles()
    summary = normalize_summary(summary)

    buffer = BytesIO()
    margin = 20 * mm
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=24 * mm,
        bottomMargin=22 * mm,
        title=summary["title"],
        author="AI Planner",
        subject=labels["kicker"],
    )
    width = A4[0] - 2 * margin

    story: list[Flowable] = [
        Paragraph(escape(labels["kicker"]), styles["kicker"]),
        Paragraph(escape(summary["title"]), styles["title"]),
        Paragraph(escape(_meta_line(meta)), styles["meta"]),
        Spacer(1, 14),
    ]

    if summary["overview"]:
        story += _section(labels["overview"], styles["section"], width)
        story.append(Paragraph(escape(summary["overview"]), styles["body"]))

    if summary["key_points"]:
        story += _section(labels["points"], styles["section"], width)
        for point in summary["key_points"]:
            story.append(
                Paragraph(escape(point), styles["bullet"], bulletText="•")
            )

    if summary["completed"]:
        story += _section(labels["completed"], styles["section"], width)
        for item in summary["completed"]:
            text = f"<b>{escape(item['task'])}</b>"
            if item["outcome"]:
                text += f" — {escape(item['outcome'])}"
            story.append(Paragraph(text, styles["bullet"], bulletText="•"))

    if summary["open_items"]:
        story += _section(labels["open"], styles["section"], width)
        for item in summary["open_items"]:
            story.append(Paragraph(escape(item), styles["bullet"], bulletText="□"))

    if summary["closing"]:
        story.append(Spacer(1, 16))
        closing = Table(
            [[Paragraph(escape(summary["closing"]), styles["closing"])]],
            colWidths=[width],
        )
        closing.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), TINT),
                    ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                    ("LEFTPADDING", (0, 0), (-1, -1), 12),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                    ("TOPPADDING", (0, 0), (-1, -1), 10),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(closing)

    def decorate(canvas, doc) -> None:  # noqa: ANN001 - reportlab callback
        fonts = _resolve_fonts()
        canvas.saveState()
        page_width, page_height = A4
        canvas.setFillColor(VIOLET)
        canvas.rect(0, page_height - 6, page_width, 6, stroke=0, fill=1)

        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(0.5)
        canvas.line(margin, 16 * mm, page_width - margin, 16 * mm)
        canvas.setFont(fonts["regular"], 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(margin, 11 * mm, "AI Planner")
        canvas.drawRightString(
            page_width - margin,
            11 * mm,
            f"{labels['page']} {doc.page}",
        )
        canvas.restoreState()

    doc.build(story, onFirstPage=decorate, onLaterPages=decorate)
    return buffer.getvalue()


def build_text(summary: dict[str, Any], meta: ReportMeta | None = None) -> str:
    """Plain-text companion to the PDF."""
    meta = meta or ReportMeta()
    labels = _labels(meta.language)
    summary = normalize_summary(summary)

    lines: list[str] = [
        summary["title"],
        "=" * max(8, min(len(summary["title"]), 60)),
        _meta_line(meta),
        "",
    ]

    def section(label: str) -> None:
        lines.extend([label.upper(), "-" * 40])

    if summary["overview"]:
        section(labels["overview"])
        lines.extend([summary["overview"], ""])

    if summary["key_points"]:
        section(labels["points"])
        lines.extend(f"- {point}" for point in summary["key_points"])
        lines.append("")

    if summary["completed"]:
        section(labels["completed"])
        for item in summary["completed"]:
            outcome = f" — {item['outcome']}" if item["outcome"] else ""
            lines.append(f"[x] {item['task']}{outcome}")
        lines.append("")

    if summary["open_items"]:
        section(labels["open"])
        lines.extend(f"[ ] {item}" for item in summary["open_items"])
        lines.append("")

    if summary["closing"]:
        section(labels["closing"])
        lines.append(summary["closing"])
        lines.append("")

    lines.append("—" * 40)
    lines.append("AI Planner")
    return "\n".join(lines).strip() + "\n"
