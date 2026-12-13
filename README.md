# AI Planner - LangChain Audio Task Tracker

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white" alt="Python 3.11">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React 18">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/Whisper-large--v3--turbo-412991?logo=openai&logoColor=white" alt="faster-whisper">
</p>

A LangChain-based AI planner that listens to a conversation or presentation through
the microphone, transcribes the audio with Whisper, analyzes the transcript against a
task list with an LLM, and updates task status on the frontend in real time.

Polish version: [README.pl.md](README.pl.md)

![AI Planner interface](docs/screenshot-en.png)

*Profile with tasks, live transcript, status panel and a generated session report.*

## Architecture

```
┌──────────────────────────────────────────────────────┐
│                   Frontend (React)                    │
│  ┌───────────┐  ┌─────────────┐  ┌────────────────┐  │
│  │ TaskList   │  │AudioRecorder│  │ LiveDashboard  │  │
│  │ CRUD       │  │ MediaStream │  │ WebSocket push │  │
│  └─────┬─────┘  └──────┬──────┘  └───────┬────────┘  │
│        └────────────────┼─────────────────┘           │
│                    REST + WebSocket                    │
└────────────────────────┼─────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────┐
│                  FastAPI Backend                      │
│  ┌───────────┐  ┌──────┴───────┐  ┌────────────────┐  │
│  │ Tasks CRUD │  │ WS Manager  │  │ LangChain      │  │
│  │ /api/tasks │  │ /ws         │  │ Orchestrator   │  │
│  └─────┬─────┘  └──────┬──────┘  └───────┬────────┘  │
│        │               │                  │           │
│  ┌─────┴─────┐  ┌──────┴──────┐  ┌───────┴────────┐  │
│  │  SQLite   │  │   Whisper   │  │  LLM (OpenAI/  │  │
│  │  (aiosqlite)│ │  lokalnie   │  │   OpenCode)    │  │
│  └───────────┘  └─────────────┘  └────────────────┘  │
└──────────────────────────────────────────────────────┘
```

## Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=py,fastapi,react,ts,vite,tailwind,sqlite,docker,git,github" alt="Python, FastAPI, React, TypeScript, Vite, Tailwind, SQLite, Docker, Git, GitHub" />
</p>

- **Backend** — FastAPI, Pydantic v2, SQLAlchemy 2 (async), aiosqlite
- **AI** — LangChain, OpenAI / OpenCode inference, faster-whisper (local, CPU/GPU)
- **Frontend** — React 18, TypeScript, Vite, TailwindCSS
- **Reports** — ReportLab (A4 PDF) + TXT
- **Deploy** — Docker Compose

## How it works

1. The user creates a task list (e.g. "Discuss the architecture", "Show the demo").
2. The user clicks "Listen" → the frontend starts the MediaRecorder API.
3. Audio is streamed to the backend over WebSocket (chunks every ~10 s).
4. Whisper transcribes each audio chunk **locally** (faster-whisper).
5. LangChain analyzes the transcript against the active tasks:
   - detects which tasks were discussed/completed,
   - generates a summary/LLM response for each task.
6. WebSocket push → task status updates in the UI (checkmark animation).
7. History is stored in SQLite.

Transcription is decoupled from LLM analysis: every chunk is always transcribed,
and only the LLM step is skipped while the previous analysis is still running, so a
slow model never swallows a transcript. The default local model is
`large-v3-turbo` with `int8` compute.

## Quick start

### Requirements
- Docker + Docker Compose (or Python 3.11 + Node 20 locally)
- An **OpenAI** or **OpenCode** key (for LLM analysis)
- Whisper runs locally; the `faster-whisper` model is downloaded on first use

### Configuration

```bash
cp .env.example .env
# Edit .env: LLM_PROVIDER + the matching key (OPENAI_API_KEY or OPENCODE_API_KEY)
```

### Run

```bash
docker compose up --build
```

Frontend: http://localhost:5173
Backend API: http://localhost:8000/docs (Swagger)

Ports can be overridden, e.g. `BACKEND_PORT=8001 FRONTEND_PORT=5181 docker compose up`.
The Whisper model is cached in the `whisper_models` volume (`/app/models`), so it is
downloaded only once.

### Development (without Docker)

**Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

### Tests

```bash
# Backend: lint + tests
cd backend
pip install -r requirements-dev.txt
ruff check .
pytest

# Frontend: lint + type-check/build + unit tests
cd frontend
npm ci
npm run lint
npm run build
npm test
```

CI (`.github/workflows/ci.yml`) runs both suites and builds the Docker images.

### Git hooks (ruff)

The `pre-commit` hook automatically fixes staged backend files (`ruff check --fix`)
and blocks the commit if any non-fixable errors remain. **It does not create commits.**

```bash
# once after cloning:
git config core.hooksPath githooks
```

### Sample audio

You can generate a synthetic English sample with `espeak-ng` and use it as a
microphone input in Chrome (or any tool that accepts a WAV file):

```bash
espeak-ng -v en -s 160 -f sample.txt -w sample.wav
ffmpeg -i sample.wav -ar 16000 -ac 1 sample-16k.wav
```

The app records at 10 s chunks, so a 20–30 s sample exercises the full pipeline
(transcript → LLM task updates → summary/PDF).

## API

### REST

| Method | Endpoint             | Description                                                       |
|--------|----------------------|-------------------------------------------------------------------|
| GET    | `/`                  | Service info                                                      |
| GET    | `/health`            | Status + active LLM (`llm_provider`, `model`) + Whisper           |
| GET    | `/api/tasks`         | Task list; `?profile_id=` narrows to a profile                    |
| POST   | `/api/tasks`         | Add a task (`profile_id` optional, `order` defaults to `max+1`)   |
| GET    | `/api/tasks/{id}`    | Task details                                                      |
| PATCH  | `/api/tasks/{id}`    | Update (e.g. `status`: `pending`/`in_progress`/`completed`)       |
| DELETE | `/api/tasks/{id}`    | Delete a task (204)                                               |
| POST   | `/api/tasks/reorder` | Set order from the supplied `order` values                        |
| GET    | `/api/profiles`      | Profiles with task counts (Default first)                         |
| POST   | `/api/profiles`      | Create an empty profile                                           |
| DELETE | `/api/profiles/{id}` | Delete a profile and its tasks (Default: 400)                     |
| GET    | `/api/profiles/{id}/tasks` | Tasks belonging to the profile                             |
| POST   | `/api/profiles/{id}/tasks` | Add a task to the profile                                  |
| DELETE | `/api/profiles/{id}/tasks/{task_id}` | Remove a task from the profile                    |
| POST   | `/api/profiles/{id}/reset` | Reset task progress in the profile (pending, no summary/LLM) |
| POST   | `/api/reports/summary` | LLM session summary → JSON with PDF (base64) and TXT          |
| GET    | `/api/config/llm`    | `{ "provider": "openai" / "opencode", "model": "..." }`           |
| PATCH  | `/api/config/llm`    | `{ "provider"?: ..., "model"?: ... }` (validates the provider key)|

### WebSocket `/ws`

`task_list_id` is the **session UUID**, not a database entity — the project has a
single global task list. A session must be opened with `start_listening` before
sending audio. In `audio_chunk` the field is accepted for compatibility, but the
source of truth is the session ID from `start_listening`.

The `language` field (`pl` or `en`) selects the **UI and processing language**: it
is forced in Whisper and passed to the LLM prompt, so the transcript, `summary`,
and `llm_response` all use the same language. Changing the language mid-session
re-sends `start_listening` with the new value.

**Client → Server:**

```json
{ "type": "start_listening", "task_list_id": "<uuid-v4>", "language": "pl", "profile_id": "<profile-uuid>" }
```
```json
{ "type": "audio_chunk", "data": "<base64_audio>", "task_list_id": "<uuid>", "timestamp": 12.5 }
```
```json
{ "type": "stop_listening" }
```
```json
{ "type": "ping" }
```

**Server → Client:**

```json
{ "type": "status", "listening": true, "task_list_id": "<uuid>", "active_tasks": 2, "language": "pl" }
```
```json
{ "type": "analysis_progress", "stage": "transcribing", "message": "...", "progress": 0.2 }
```
```json
{ "type": "transcript", "text": "...", "timestamp": 12.5, "confidence": 0.47, "language": "pl" }
```
```json
{
  "type": "task_update",
  "task_id": "<uuid>",
  "title": "Discuss the architecture",
  "status": "completed",
  "summary": "...",
  "llm_response": "...",
  "confidence": 0.87,
  "timestamp": 12.5
}
```
```json
{ "type": "error", "message": "...", "code": "PROCESSING_FAILED" }
```

Error codes: `INVALID_JSON`, `UNKNOWN_MESSAGE_TYPE`, `MISSING_TASK_LIST_ID`,
`INVALID_TASK_LIST_ID`, `INVALID_LANGUAGE`, `INVALID_PROFILE_ID`,
`PROFILE_NOT_FOUND`, `NOT_LISTENING`, `NO_TASK_LIST`, `EMPTY_AUDIO`,
`PROCESSING_FAILED`.

### Task profiles

A profile is a named workspace that owns tasks. One **Default** profile is created
automatically and cannot be deleted. Pick a profile at the top of the task list;
added and deleted tasks go to the active profile. `Reset` restores every task in the
profile to its initial state (`pending`, no summary, LLM response, confidence, or
`completed_at`) — titles and order are kept. Deleting a profile also deletes its
tasks (with confirmation).

### Session summaries

The **Summary** panel (below the transcript) collects the whole session transcript
and, on request, asks the LLM for a report: title, overview, key points, completed
tasks, open tasks, and a closing note. The report is rendered on the backend as a
styled PDF (A4, Unicode — Polish diacritics) and as a `.txt` file.

- The **PDF** button in the transcript header generates the summary and downloads
  the PDF in one click; the panel below shows the same report with separate
  PDF/TXT download buttons.
- `POST /api/reports/summary` accepts `language`, `transcript`, and an optional
  `profile_id`; it returns the content plus `pdf_base64` and `txt`.
- Either the transcript **or** profile tasks are enough (without a recording the
  report describes the task list state).
- The panel can be resized: three heights (`C`/`N`/`T`) plus a full-screen mode.
- Downloads: `aiplanner-summary-<date>.pdf` and `.txt`.

The PDF requires a Unicode font — the Docker image installs `fonts-liberation`
(Liberation Sans / DejaVu Sans are also detected locally).

### Example report

<img src="docs/report-en.png" alt="Generated A4 PDF report" width="640">

*The styled A4 PDF written by the backend for the session above; the same content is downloadable as `.txt`.*

## LLM configuration

In `.env` or through `/api/config/llm` (switch provider/model at runtime).

```env
# "openai" or "opencode"
LLM_PROVIDER=openai

# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o

# OpenCode inference (OpenAI-compatible)
OPENCODE_API_KEY=oc_sk-...
OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
OPENCODE_MODEL=deepseek-v4.1-flash

# Local Whisper
WHISPER_PROVIDER=faster-whisper
FASTER_WHISPER_MODEL=large-v3-turbo
FASTER_WHISPER_DEVICE=cpu
FASTER_WHISPER_COMPUTE_TYPE=int8
```

`OPENCODE_BASE_URL`: **Go** subscription → `/inference/go/openai/v1`; key billed
from **balance** → `/inference/openai/v1` (different endpoint, same key).

The backend **will not start** (fail-fast) if the key for the selected
`LLM_PROVIDER` (or for `WHISPER_PROVIDER=openai`) is missing.

### Environment variables

All variables are optional except the key required by the selected provider.

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_PROVIDER` | `openai` | `openai` or `opencode` |
| `OPENAI_API_KEY` | — | Required when `LLM_PROVIDER=openai` or `WHISPER_PROVIDER=openai` |
| `OPENAI_MODEL` | `gpt-4o` | OpenAI model for task analysis |
| `OPENCODE_API_KEY` | — | Required when `LLM_PROVIDER=opencode` (`oc_sk_...`) |
| `OPENCODE_BASE_URL` | `https://opencode.ai/inference/go/openai/v1` | OpenAI-compatible endpoint (Go); use `/inference/openai/v1` for balance |
| `OPENCODE_MODEL` | `deepseek-v4.1-flash` | OpenCode model |
| `WHISPER_PROVIDER` | `faster-whisper` | `faster-whisper` (local) or `openai` |
| `FASTER_WHISPER_MODEL` | `large-v3-turbo` | `tiny`, `base`, `small`, `medium`, `large-v2`, `large-v3`, `large-v3-turbo` |
| `FASTER_WHISPER_DEVICE` | `cpu` | `cpu` or `cuda` |
| `FASTER_WHISPER_COMPUTE_TYPE` | `int8` | `int8` (fast on CPU) or `float32`/`float16` |
| `OPENAI_WHISPER_MODEL` | `whisper-1` | Only when `WHISPER_PROVIDER=openai` |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/aiplanner.db` | Database |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins |
| `LOG_LEVEL` | `INFO` | Log level (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |

Docker additionally sets `HF_HOME=/app/models` (Whisper model cache in the
`whisper_models` volume) — that is not a `Settings` variable.

## Project structure

```
AIPlanner/
├── docker-compose.yml
├── .env.example
├── README.md
├── README.pl.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py
│   ├── config.py
│   ├── database/
│   │   ├── __init__.py
│   │   ├── connection.py
│   │   ├── models.py
│   │   └── crud.py
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── task.py
│   │   ├── profile.py
│   │   ├── report.py
│   │   └── websocket.py
│   ├── services/
│   │   ├── __init__.py
│   │   ├── whisper_service.py
│   │   ├── langchain_service.py
│   │   ├── report_service.py
│   │   └── task_analyzer.py
│   └── routers/
│       ├── __init__.py
│       ├── tasks.py
│       ├── profiles.py
│       ├── reports.py
│       ├── config.py
│       └── websocket.py
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── index.css
│       ├── types/
│       │   └── index.ts
│       ├── services/
│       │   └── api.ts
│       ├── hooks/
│       │   ├── useWebSocket.ts
│       │   ├── useAudio.ts
│       │   └── useSummaryReport.ts
│       └── components/
│           ├── TaskList.tsx
│           ├── TaskItem.tsx
│           ├── ProfilesBar.tsx
│           ├── AudioRecorder.tsx
│           ├── LiveDashboard.tsx
│           ├── TranscriptView.tsx
│           ├── SummaryPanel.tsx
│           └── ConfigPanel.tsx
└── data/
    └── .gitkeep
```

Added during the cleanup: `backend/tests/` (pytest), `backend/ruff.toml`,
`backend/requirements-dev.txt`, `frontend/src/lib/` (logic with vitest tests),
`.github/workflows/ci.yml` (lint/test/build/Docker), and `.dockerignore` for both
images.
