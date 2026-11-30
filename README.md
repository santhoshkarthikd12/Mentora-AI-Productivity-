# Mentora

Mentora is a single-user productivity companion web application built with Node.js, Express, SQLite, and vanilla HTML/CSS/JavaScript. It tracks tasks, goals, daily habits, mood check-ins, and provides an AI chat assistant grounded in your stored progress data.

> Note: This is my first project. It was built to learn full-stack web development, SQLite persistence, and AI API integration. No API keys are shipped with this repository — users provide their own Gemini API key (or run local Ollama).

## Implemented Features

- **Onboarding Flow**: 9-step onboarding (`web.app/onboarding.html`) that records baseline metrics, focus areas, a weekly schedule, and a 30-day plan, then creates initial daily habits via `/api/goals`.
- **Dashboard (`web.app/dashboard.html`)**:
  - 30-day consistency percentage, current streak, missed days, and active day count derived from `tasks` and `habit_logs`.
  - Task CRUD (`GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`) with status filtering.
  - Goal and habit CRUD (`GET/POST /api/goals`, `PATCH/DELETE /api/goals/:id`) and daily habit logging (`POST /api/goals/:id/log`).
  - Persistent mood check-in (`POST /api/mood`, `GET /api/mood/latest`).
  - 30-day execution board, preference toggles, and optional session-only Gemini API key entry.
- **AI Chat (`web.app/bot.html`)**:
  - Multi-turn chat sessions stored in SQLite (`chat_sessions` and `chat_messages`), with automatic summarization of older turns.
  - Bring-Your-Own-Key (BYOK) Gemini API integration: enter your own Gemini API key in the browser UI (stored only in `sessionStorage` and sent via `x-gemini-api-key`) or set `GEMINI_API_KEY` in your local `.env`.
  - Optional local Ollama fallback when no Gemini key is provided.
  - Session history listing, loading, single-session deletion, and full history clearing.

## Technology Stack

- **Runtime & Server**: Node.js (`>=18.0.0`), Express 5
- **Database**: SQLite (`sqlite3`)
- **AI Backend**: Google Gemini API (`generateContent` over `fetch`) or optional local Ollama HTTP API
- **Frontend**: Vanilla HTML, CSS, and JavaScript served from `web.app/`
- **Tests**: Node.js built-in test runner (`node:test`)

## Prerequisites

- Node.js `>= 18.0.0`
- One of the following for AI chat:
  - Your own **Gemini API key** (entered in the browser UI or in `.env`), or
  - Local [Ollama](https://ollama.com/) instance (default model: `orca-mini`)

## Installation

```bash
git clone <repository-url>
cd "AI companion"
npm install
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

## Environment Variable Setup

Configure `.env` based on `.env.example` (no API keys are required to start the app; users can enter their own Gemini API key in the UI):

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address (`127.0.0.1` restricts access to localhost) |
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | `development` | Node environment |
| `ALLOWED_ORIGINS` | empty | Optional comma-separated origins allowed for cross-origin mutations |
| `DB_PATH` | `./mentora.db` | SQLite database file path |
| `GEMINI_API_KEY` | empty | Optional server-side Gemini API key (leave empty for BYOK browser entry) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Optional local Ollama server URL (`http` or `https`) |
| `OLLAMA_MODEL` | `orca-mini` | Optional local Ollama model name |

Never commit `.env` or `*.db` files. Both are excluded in `.gitignore`.

## Development

Start the server:

```bash
npm start
```

Or run with file watching during development:

```bash
npm run dev
```

Open `http://127.0.0.1:3000` in your browser, complete onboarding, open **AI Chat** (or **Settings**), and click **API Key** to enter your own Gemini API key for the session.

## Testing

Run syntax checks and the automated API/security test suite:

```bash
npm run check
npm test
```

Run dependency vulnerability check:

```bash
npm audit
```

## Deployment

Mentora is designed as a single-user application and does not include built-in multi-user authentication.

- **Local / Self-Hosted**: Keep `HOST=127.0.0.1` so the server is only reachable on localhost.
- **Remote / Container Hosting**:
  - Do not expose this server directly to the public internet without placing it behind an authenticated reverse proxy, VPN, or private network.
  - Set `HOST=0.0.0.0`, `NODE_ENV=production`, and `TRUST_PROXY=true` if running behind a reverse proxy over HTTPS.
  - Mount persistent storage for SQLite and set `DB_PATH` to a path inside the persistent volume.
  - Keep `GEMINI_API_KEY` empty if each visitor should supply their own Gemini API key in the UI.

## Security Reporting

If you discover a security issue in this repository, do not open a public issue with exploit details or credentials. Report vulnerabilities privately to the repository maintainer via GitHub Security Advisories or private contact before public disclosure.

## License

No license file is currently included in this repository.
