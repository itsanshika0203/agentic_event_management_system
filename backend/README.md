# Smart Event Management API

Member 1 backend foundation for authentication, user administration, and event registrations. The API uses FastAPI, SQLAlchemy, PostgreSQL, Alembic, Argon2 password hashing, and signed JWTs. Read-only admin observability and dashboard APIs are included; the agent runner must call the observability service helpers when it writes runs and tool calls. The LangChain agent itself is outside this Member 1 backend slice.

## Local setup

1. Create a virtual environment and install dependencies:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Copy the repository `.env.example` to `backend/.env`; set a unique `JWT_SECRET`, a reachable `DATABASE_URL`, and `SEED_ADMIN_PASSWORD` for the first admin account.
3. Create the PostgreSQL database, then apply migrations and run the API:

   ```powershell
   alembic upgrade head
   uvicorn app.main:app --reload
   ```

The API is available at `http://localhost:8000`; OpenAPI docs are at `/docs`. An admin is seeded only when `SEED_ADMIN_PASSWORD` is configured. Public registration always creates a `USER` account.

## Implemented API

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/events/{event_id}/register`, `DELETE /api/events/{event_id}/register`
- `GET /api/events/{event_id}/registrations` (admin), `GET /api/registrations/me`
- `GET /api/admin/users`, `PATCH /api/admin/users/{user_id}/role`
- `GET /api/admin/agent-runs` (filters: status, user, date range, tool, error), `GET /api/admin/agent-runs/{run_id}`
- `GET /api/dashboard/stats`
- `GET /api/health`

Errors use `{ "detail": "...", "code": "..." }`, with optional `fields`. Registration rules and service signatures live in `app/services/registration_service.py`; event-row locking serializes capacity checks on PostgreSQL, and a unique `(user_id, event_id)` constraint prevents duplicate records.

The migrations supply `users`, `venues`, `events`, `registrations`, `agent_sessions`, `agent_runs`, `tool_calls`, and `audit_logs`. Event and venue APIs are not included in this Member 1 backend slice. Registration service functions add audit entries in the same transaction. `app/services/observability_service.py` contains the session/run/tool-call write helpers for the LangChain integration to use; those helpers leave commit control to the caller.

## Guardrails, evals and latency

See the root [README](../README.md) for the full description. Quick reference:

- Rails: `app/guardrails/` (`service.py` wrapper, `config/config.yml`, `config/actions.py`, `config/rails.co`), wired into `AgentRunner.run` in `app/agent/runner.py`.
- Settings: `GUARDRAILS_ENABLED` (default true) and `GUARDRAILS_FAIL_OPEN` (default false). Requires Python 3.10 or newer.
- Evals: `python -m evals.run_evals guardrails` (offline) and `python -m evals.run_evals agent` (needs `OPENROUTER_API_KEY`).
- Latency: per-run `agent_latency` log line and `AgentRunner.timings`, split by guardrails, LLM, tools and other.
