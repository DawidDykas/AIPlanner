# AI Planner - LangChain Audio Task Tracker

System planera AI oparty na LangChain, który nasłuchuje rozmowy/prezentacji przez mikrofon,
transkribuje audio za pomocą Whisper, analizuje transkrypcję względem listy tasków za pomocą LLM
i w czasie rzeczywistym aktualizuje status zadań na froncie.

## Architektura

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

| Warstwa       | Technologia                          |
|---------------|--------------------------------------|
| Frontend      | React 18 + Vite + TailwindCSS + TS  |
| Backend       | FastAPI + Python 3.11+               |
| ORM           | SQLAlchemy 2.0 (async)               |
| LLM Framework | LangChain 0.3+                       |
| LLM           | OpenAI API / OpenCode inference      |
| Transkrypcja  | faster-whisper (lokalnie, CPU/GPU)   |
| Baza danych   | SQLite (aiosqlite)                   |
| Real-time     | WebSocket (fastapi)                  |
| Deployment    | Docker + docker-compose              |

## Flow działania

1. User tworzy listę tasków (np. "Omów architekturę", "Pokaż demo")
2. User klika "Nasłuchuj" → front uruchamia MediaRecorder API
3. Audio streamuje do backendu przez WebSocket (chunki co ~5s)
4. Whisper transkribuje chunk audio **lokalnie** (faster-whisper)
5. LangChain analizuje transkrypcję vs aktywne taski:
   - Wykrywa które taski zostały poruszony/zakończone
   - Generuje podsumowanie/odpowiedź LLM dla każdego taska
6. WebSocket push → status taska aktualizuje się na froncie (animacja checkmark)
7. Historia zapisywana w SQLite

## Szybki start

### Wymagania
- Docker + Docker Compose (albo Python 3.11 + Node 20 lokalnie)
- Klucz **OpenAI** albo **OpenCode** (do analizy LLM)
- Whisper działa lokalnie; model `faster-whisper` pobiera się przy pierwszym użyciu

### Konfiguracja

```bash
cp .env.example .env
# Edytuj .env: LLM_PROVIDER + odpowiedni klucz (OPENAI_API_KEY lub OPENCODE_API_KEY)
```

### Uruchomienie

```bash
docker compose up --build
```

Frontend: http://localhost:5173
Backend API: http://localhost:8000/docs (Swagger)

Porty można nadpisać, np. `BACKEND_PORT=8001 FRONTEND_PORT=5181 docker compose up`.
Model Whispera jest cache'owany w wolumenie `whisper_models` (`/app/models`), więc
pobiera się tylko raz.

### Development (bez Docker)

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

### Testy

```bash
# Backend: lint + testy
cd backend
pip install -r requirements-dev.txt
ruff check .
pytest

# Frontend: type-check/build + testy jednostkowe
cd frontend
npm ci
npm run build
npm test
```

CI (`.github/workflows/ci.yml`) uruchamia oba zestawy oraz buduje obrazy Dockera.

### Hooki git (ruff)

Hook `pre-commit` automatycznie poprawia staged pliki backendu (`ruff check --fix`)
i blokuje commit, jeśli zostaną nieautomatyzowalne błędy. **Nie tworzy commitów.**

```bash
# jednorazowo po klonie:
git config core.hooksPath githooks
```

## API

### REST Endpoints

| Method | Endpoint              | Opis                          |
|--------|-----------------------|-------------------------------|
| GET    | `/api/tasks`          | Lista wszystkich tasków       |
| POST   | `/api/tasks`          | Dodaj nowy task               |
| GET    | `/api/tasks/{id}`     | Szczegóły taska               |
| PATCH  | `/api/tasks/{id}`     | Aktualizuj task               |
| DELETE | `/api/tasks/{id}`     | Usuń task                     |
| POST   | `/api/tasks/reorder`  | Zmień kolejność tasków        |
| GET    | `/api/config/llm`     | Aktualna konfiguracja LLM     |
| PATCH  | `/api/config/llm`     | Zmień providera LLM           |

### WebSocket `/ws`

**Client → Server:**
```json
{
  "type": "audio_chunk",
  "data": "<base64_encoded_audio>",
  "task_list_id": "list-uuid"
}
```

**Server → Client (transkrypcja):**
```json
{
  "type": "transcript",
  "text": "Użytkownik mówi o architekturze mikroserwisów...",
  "timestamp": 12.5,
  "confidence": 0.92
}
```

**Server → Client (aktualizacja taska):**
```json
{
  "type": "task_update",
  "task_id": "task-uuid",
  "title": "Omów architekturę",
  "status": "completed",
  "summary": "Omówiono architekturę mikroserwisów - podział na services, komunikacja przez API Gateway",
  "confidence": 0.87,
  "llm_response": "Pełna odpowiedź modelu..."
}
```

**Server → Client (błąd):**
```json
{
  "type": "error",
  "message": "Whisper API timeout",
  "code": "TRANSCRIPTION_FAILED"
}
```

## Konfiguracja LLM

W `.env` lub przez API `/api/config/llm` (zmiana providera/modelu w runtime).

```env
# "openai" albo "opencode"
LLM_PROVIDER=openai

# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o

# OpenCode inference (OpenAI-compatible)
OPENCODE_API_KEY=oc_sk-...
OPENCODE_BASE_URL=https://opencode.ai/inference/openai/v1
OPENCODE_MODEL=deepseek-v4.1-flash

# Whisper lokalnie
WHISPER_PROVIDER=faster-whisper
FASTER_WHISPER_MODEL=small
FASTER_WHISPER_DEVICE=cpu
```

Backend **nie wystartuje** (fail-fast), jeśli brakuje klucza dla wybranego
`LLM_PROVIDER` (albo dla `WHISPER_PROVIDER=openai`).

## Struktura projektu

```
AIPlanner/
├── docker-compose.yml
├── .env.example
├── README.md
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
│   │   └── websocket.py
│   ├── services/
│   │   ├── __init__.py
│   │   ├── whisper_service.py
│   │   ├── langchain_service.py
│   │   └── task_analyzer.py
│   └── routers/
│       ├── __init__.py
│       ├── tasks.py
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
│       │   └── useAudio.ts
│       └── components/
│           ├── TaskList.tsx
│           ├── TaskItem.tsx
│           ├── AudioRecorder.tsx
│           ├── LiveDashboard.tsx
│           ├── TranscriptView.tsx
│           └── ConfigPanel.tsx
└── data/
    └── .gitkeep
```

Elementy dodane w ramach porządków: `backend/tests/` (pytest), `backend/ruff.toml`,
`backend/requirements-dev.txt`, `frontend/src/lib/` (logika z testami vitest),
`.github/workflows/ci.yml` (lint/test/build/Docker) oraz `.dockerignore` dla obu
obrazów.
