# AI Planner - LangChain Audio Task Tracker

System planera AI oparty na LangChain, który nasłuchuje rozmowy/prezentacji przez mikrofon,
transkribuje audio za pomocą Whisper, analizuje transkrypcję względem listy tasków za pomocą LLM
i w czasie rzeczywistym aktualizuje status zadań na froncie.

Wersja angielska: [README.md](README.md)

![Interfejs AI Planner](docs/screenshot-pl.png)

*Profil z zadaniami, transkrypcja na żywo, panel statusu i wygenerowany raport sesji.*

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
| Raporty       | ReportLab (PDF) + plik tekstowy      |
| Deployment    | Docker + docker-compose              |

## Wersje zależności

Backend ma przypięte wersje w `backend/requirements.txt`; frontend deklaruje zakresy
w `package.json`, a dokładne wersje zamraża `package-lock.json` (poniżej: zainstalowane).

**Backend (Python 3.11):**

| Pakiet | Wersja |
|--------|--------|
| fastapi | 0.115.6 |
| uvicorn[standard] | 0.34.0 |
| pydantic | 2.10.4 |
| pydantic-settings | 2.7.1 |
| SQLAlchemy[asyncio] | 2.0.36 |
| aiosqlite | 0.20.0 |
| langchain | 0.3.13 |
| langchain-core | 0.3.28 |
| langchain-openai | 0.2.14 |
| openai | 1.58.1 |
| faster-whisper | 1.1.0 |
| reportlab | 4.2.5 |
| python-dotenv | 1.0.1 |

**Frontend (Node 20) — runtime:**

| Pakiet | Wersja |
|--------|--------|
| react | 18.3.1 |
| react-dom | 18.3.1 |
| clsx | 2.1.1 |
| lucide-react | 0.468.0 |
| @fontsource-variable/space-grotesk | 5.3.1 |

**Frontend (Node 20) — narzędzia:**

| Pakiet | Wersja |
|--------|--------|
| vite | 6.4.6 |
| @vitejs/plugin-react | 4.7.0 |
| typescript | 5.6.3 |
| tailwindcss | 3.4.19 |
| postcss | 8.5.35 |
| autoprefixer | 10.7.1 |
| vitest | 3.2.7 |
| eslint | 10.17.0 |
| typescript-eslint | 8.75.0 |
| eslint-plugin-react-hooks | 7.1.1 |
| eslint-plugin-react-refresh | 0.5.8 |
| @eslint/js | 10.0.1 |
| globals | 17.15.0 |
| @types/react | 18.3.32 |
| @types/react-dom | 18.3.7 |

## Flow działania

1. User tworzy listę tasków (np. "Omów architekturę", "Pokaż demo")
2. User klika "Nasłuchuj" → front uruchamia MediaRecorder API
3. Audio streamuje do backendu przez WebSocket (chunki co ~10 s)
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

# Frontend: lint + type-check/build + testy jednostkowe
cd frontend
npm ci
npm run lint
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

### REST

| Method | Endpoint             | Opis                                                              |
|--------|----------------------|-------------------------------------------------------------------|
| GET    | `/`                  | Info o serwisie                                                   |
| GET    | `/health`            | Status + aktywny LLM (`llm_provider`, `model`) + Whisper          |
| GET    | `/api/tasks`         | Lista tasków; `?profile_id=` zawęża do profilu                    |
| POST   | `/api/tasks`         | Dodaj task (`profile_id` opcjonalnie, `order` domyślnie `max+1`)  |
| GET    | `/api/tasks/{id}`    | Szczegóły taska                                                   |
| PATCH  | `/api/tasks/{id}`    | Aktualizacja (m.in. `status`: `pending`/`in_progress`/`completed`)|
| DELETE | `/api/tasks/{id}`    | Usuń task (204)                                                   |
| POST   | `/api/tasks/reorder` | Ustaw kolejność wg przekazanych `order`                           |
| GET    | `/api/profiles`      | Lista profili z liczbą tasków (Default pierwszy)                  |
| POST   | `/api/profiles`      | Utwórz pusty profil                                              |
| DELETE | `/api/profiles/{id}` | Usuń profil wraz z jego taskami (Default: 400)                    |
| GET    | `/api/profiles/{id}/tasks` | Taski należące do profilu                                 |
| POST   | `/api/profiles/{id}/tasks` | Dodaj task do profilu                                     |
| DELETE | `/api/profiles/{id}/tasks/{task_id}` | Usuń task z profilu                            |
| POST   | `/api/profiles/{id}/reset` | Reset postępu tasków w profilu (pending, bez summary/LLM)  |
| POST   | `/api/reports/summary` | Podsumowanie sesji z LLM → JSON z PDF (base64) i TXT       |
| GET    | `/api/config/llm`    | `{ "provider": "openai" / "opencode", "model": "..." }`            |
| PATCH  | `/api/config/llm`    | `{ "provider"?: ..., "model"?: ... }` (waliduje klucz providera)  |

### WebSocket `/ws`

`task_list_id` to **UUID sesji**, nie encja w bazie — projekt ma jedną globalną
listę tasków. Sesję trzeba otworzyć przez `start_listening` przed wysłaniem audio.
W `audio_chunk` pole jest przyjmowane dla zgodności, ale źródłem prawdy jest ID
sesji z `start_listening`.

Pole `language` (`pl` albo `en`) wybiera język **UI oraz przetwarzania**: jest
wymuszane w Whisperze i przekazywane do promptu LLM, więc transkrypcja,
`summary` i `llm_response` są w tym samym języku. Zmiana języka w trakcie sesji
wysyła ponownie `start_listening` z nową wartością.

**Client → Server:**

```json
{ "type": "start_listening", "task_list_id": "<uuid-v4>", "language": "pl", "profile_id": "<uuid-profilu>" }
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
  "title": "Omów architekturę",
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

Kody błędów: `INVALID_JSON`, `UNKNOWN_MESSAGE_TYPE`, `MISSING_TASK_LIST_ID`,
`INVALID_TASK_LIST_ID`, `INVALID_LANGUAGE`, `INVALID_PROFILE_ID`,
`PROFILE_NOT_FOUND`, `NOT_LISTENING`, `NO_TASK_LIST`, `EMPTY_AUDIO`,
`PROCESSING_FAILED`.

### Profile tasków

Profil to nazwany workspace, do którego należą taski. Jeden profil **Default**
powstaje automatycznie i nie da się go usunąć. W UI wybierasz profil u góry
listy tasków; dodawane i usuwane taski trafiają do aktywnego profilu. `Reset`
przywraca wszystkim taskom profilu stan początkowy (`pending`, bez summary,
LLM response, confidence i `completed_at`) — tytuły i kolejność zostają.
Usunięcie profilu usuwa też jego taski (z potwierdzeniem).

### Podsumowania sesji

Panel **Podsumowanie** (pod transkrypcją) zbiera całą transkrypcję sesji i na
żądanie prosi LLM o raport: tytuł, omówienie, najważniejsze punkty, ukończone
zadania, pozostałe zadania i zamknięcie. Raport jest renderowany po stronie
backendu jako stylizowany PDF (A4, Unicode — polskie znaki) i jako plik `.txt`.

- `POST /api/reports/summary` przyjmuje `language`, `transcript` i opcjonalne
  `profile_id`; zwraca treść oraz `pdf_base64` i `txt`.
- Przycisk **PDF** w nagłówku transkrypcji generuje podsumowanie i od razu
  pobiera plik; panel poniżej pokazuje ten sam raport.
- Do generowania wystarczy transkrypcja **albo** zadania w profilu (bez nagrania
  raport opisuje stan listy zadań).
- Panel można powiększać: trzy wysokości (`C`/`N`/`T`) oraz tryb pełnoekranowy.
- Pobieranie: osobne pliki `aiplanner-summary-<data>.pdf` i `.txt`.

PDF wymaga fontu Unicode — obraz Dockera instaluje `fonts-liberation`
(Liberation Sans / DejaVu Sans są też wykrywane lokalnie).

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
OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
OPENCODE_MODEL=deepseek-v4.1-flash

# Whisper lokalnie
WHISPER_PROVIDER=faster-whisper
FASTER_WHISPER_MODEL=large-v3-turbo
FASTER_WHISPER_DEVICE=cpu
FASTER_WHISPER_COMPUTE_TYPE=int8
```

`OPENCODE_BASE_URL`: subskrypcja **Go** → `/inference/go/openai/v1`; klucz
rozliczany z **salda** → `/inference/openai/v1` (inny endpoint, ten sam klucz).

Backend **nie wystartuje** (fail-fast), jeśli brakuje klucza dla wybranego
`LLM_PROVIDER` (albo dla `WHISPER_PROVIDER=openai`).

### Zmienne środowiskowe

Wszystkie zmienne są opcjonalne poza kluczem wymaganym przez wybrany provider.

| Zmienna | Domyślnie | Opis |
|---------|-----------|------|
| `LLM_PROVIDER` | `openai` | `openai` albo `opencode` |
| `OPENAI_API_KEY` | — | Wymagane gdy `LLM_PROVIDER=openai` lub `WHISPER_PROVIDER=openai` |
| `OPENAI_MODEL` | `gpt-4o` | Model OpenAI do analizy tasków |
| `OPENCODE_API_KEY` | — | Wymagane gdy `LLM_PROVIDER=opencode` (`oc_sk_...`) |
| `OPENCODE_BASE_URL` | `https://opencode.ai/inference/go/openai/v1` | Endpoint OpenAI-compatible (Go); dla salda użyj `/inference/openai/v1` |
| `OPENCODE_MODEL` | `deepseek-v4.1-flash` | Model OpenCode |
| `WHISPER_PROVIDER` | `faster-whisper` | `faster-whisper` (lokalnie) albo `openai` |
| `FASTER_WHISPER_MODEL` | `large-v3-turbo` | `tiny`, `base`, `small`, `medium`, `large-v2`, `large-v3`, `large-v3-turbo` |
| `FASTER_WHISPER_DEVICE` | `cpu` | `cpu` albo `cuda` |
| `FASTER_WHISPER_COMPUTE_TYPE` | `int8` | `int8` (szybko na CPU) albo `float32`/`float16` |
| `OPENAI_WHISPER_MODEL` | `whisper-1` | Tylko gdy `WHISPER_PROVIDER=openai` |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/aiplanner.db` | Baza danych |
| `CORS_ORIGINS` | `http://localhost:5173` | Lista originów po przecinku |
| `LOG_LEVEL` | `INFO` | Poziom logów (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |

Docker ustawia dodatkowo `HF_HOME=/app/models` (cache modelu Whisper w wolumenie
`whisper_models`) — to nie jest zmienna `Settings`.

## Struktura projektu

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
