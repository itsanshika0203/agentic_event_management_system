# Agentic AI Smart Event Management System

Full-stack event platform where users can manage events through a normal UI **or** by chatting with a
LangGraph agent that selects tools, executes them through backend services, observes results and replies.

| Layer | Tech |
|---|---|
| Frontend | React 18 + Vite, Tailwind CSS, Recharts, React Router |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy 2, Alembic |
| Database | PostgreSQL 16 + pgvector |
| Agent | LangGraph (state graph with tool loop), OpenAI tool calling |
| RAG | pypdf loader, LangChain text splitter, OpenAI embeddings, pgvector cosine search |
| Security | JWT, Argon2 password hashing, role-based access (ADMIN / USER) |
| Tests / Deploy | Pytest (39 tests), Playwright spec, Docker Compose |

---------------------------------------------------------------------------------------------------

## 0. Run with one command: `python app.py`

```bash
python app.py
```
Then open **http://localhost:8000**. That single command installs the Python packages if needed, creates the
database, runs migrations, seeds demo data, indexes the policy PDFs and serves both the website and the API.
Node.js is **not** required (the built frontend is included in `backend/static`).

**Only prerequisite: PostgreSQL with pgvector** on `localhost:5432` (user `eventuser`, password `eventpass`).
Fastest way if you have Docker:
```bash
docker run -d --name eventdb -p 5432:5432 -e POSTGRES_USER=eventuser -e POSTGRES_PASSWORD=eventpass \
  -e POSTGRES_DB=eventdb pgvector/pgvector:pg16
```
Options: `python app.py --port 9000 --no-browser`. Use a virtual environment if pip refuses to install globally.
To change the frontend, edit `frontend/src`, run `npm install && npm run build` there, and copy `frontend/dist` over `backend/static`.

---------------------------------------------------------------------------------------------------

## 1. Quick start with Docker

```bash
cp backend/.env.example .env          # optional: add OPENAI_API_KEY and a real JWT_SECRET
docker compose up --build
```
Open **http://localhost:8080** (API docs: http://localhost:8000/docs).
On start the backend runs migrations, seeds demo data and indexes the 6 policy PDFs.

| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | Admin@12345 |
| User | user@example.com | User@12345 |

## 2. Run locally without Docker

Prerequisites: Python 3.11+, Node 20+, PostgreSQL 16 with the **pgvector** extension
(`apt install postgresql-16-pgvector`, or `brew install pgvector`).

```bash
# --- database
createuser -P eventuser          # password: eventpass   (needs superuser once, for CREATE EXTENSION)
createdb -O eventuser eventdb

# --- backend
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # edit DATABASE_URL / OPENAI_API_KEY if needed
alembic upgrade head                                   # create tables + pgvector extension
python -m app.scripts.seed                             # demo data + generates & indexes policy PDFs
uvicorn app.main:app --reload --port 8000

# --- frontend (new terminal)
cd frontend
npm install
npm run dev                                            # http://localhost:5173 (proxies /api to :8000)
```

## 3. AI modes: OpenAI vs offline

| | `OPENAI_API_KEY` set (**use this for your evaluation**) | No key (offline mode) |
|---|---|---|
| LLM | `gpt-4o-mini` (configurable) with real tool calling, free-form language | Deterministic rule-based planner that emits the same tool calls |
| Embeddings | `text-embedding-3-small` (1536-d) | Local feature-hashing embedder (lexical, weaker) |
| Purpose | Real behaviour | Runs and tests everything with no external service |

Switching is automatic (`LLM_PROVIDER=auto`). Chunks record which embedding model made them, and search only
uses chunks from the active model. **After adding an API key, re-index** so policy search uses real embeddings:
`python -m app.scripts.seed` (re-embeds automatically when the model changes).
`/api/health` shows which mode is active. The offline planner understands a fixed set of phrasings
(see demo script below); with OpenAI the assistant handles free-form requests.

## 4. Demonstration script (matches the brief)

1. Sign in as **admin** -> Events -> *Create event* (or in the assistant: `Create an event titled 'LLM Agents Workshop' on 2026-12-12 at 10:00 for 2 hours at Innovation Lab with capacity 30`).
2. Sign out, sign in as **user** -> **AI Assistant**.
3. `Find an AI workshop this weekend` -> `search_events` (if nothing matches the exact dates the agent retries without dates and says so).
4. `Register me for this workshop` -> `check_venue_availability` -> `register_participant`.
5. `What is the cancellation policy?` -> `search_event_policy` (RAG; answer cites `cancellation_policy.pdf`).
6. `Cancel my registration` -> the agent asks to confirm -> click **Yes** (destructive actions are server-enforced).
7. Dashboard shows updated counts. Sign in as admin -> **Agent activity** to inspect runs, tool inputs/outputs, latency, errors.

Multi-step one-liner: `Find an AI workshop this weekend and register me`.

## 5. Project structure

```
backend/app/
  main.py            FastAPI app, middleware (request id, latency), error handlers
  api/               auth, users, events, venues, registrations, chat, dashboard, knowledge
  core/              config, security (JWT/Argon2), logging, time utils
  models/ schemas/   SQLAlchemy tables (10) and Pydantic models
  services/          ALL business rules (the only layer that touches the DB)
  agent/             state.py, graph.py, nodes.py, prompts.py, llm.py, intent.py, offline_llm.py, context.py
  tools/             event_tools, venue_tools, registration_tools, rag_tools (thin wrappers over services)
  rag/               loader, chunker, embeddings, retriever, pipeline
  observability/     tracker.py (agent_runs + tool_calls)
  scripts/           seed.py, generate_documents.py
backend/alembic/     migration 0001 (schema + CREATE EXTENSION vector + HNSW index)
backend/tests/       39 pytest tests
frontend/src/        pages/ (12 pages), components/, lib/
frontend/e2e/        Playwright demo spec
```

## 6. How the agent works

```
START -> understand(intent) -> agent(LLM) --tool calls?--> tools -> agent ... -> finalize -> END
```
* The LLM only sees tool schemas. Tools call services; services use SQLAlchemy. **The LLM never touches PostgreSQL.**
* `AgentState`: user_id, message, messages, intent, tool_calls, tool_results, retrieved_documents, final_response.
* **Permissions** are enforced in services using the real logged-in user, not what the LLM claims.
* **Confirmation**: `cancel_event` and `cancel_registration` execute only if the previous turn requested
  that exact action *and* the current message is an explicit "yes". This is code (`nodes.py`), not a prompt rule.
* **Grounding**: policy answers come only from retrieved passages; below the similarity threshold the
  assistant says the documents don't cover it.
* **Reliability**: tool errors become structured results; DB errors retried once; max-step guard; every run and tool call is logged.

Tools: `search_events, create_event, update_event, cancel_event, check_venue_availability, register_participant,
cancel_registration, get_event_details, search_event_policy` plus `get_my_registrations` (registration status).
`check_venue_availability` accepts either an `event_id` (seats/status) or a venue + time window (conflicts).

## 7. Tests

```bash
cd backend && pytest                 # needs the Postgres server; uses a separate eventdb_test database
```
Covers auth/RBAC, event + venue rules (conflicts, capacity), registrations (duplicates, capacity,
concurrent registrations never oversell), RAG (PDF loading, chunking, pgvector retrieval, upload), the agent
(multi-step workflow, context, confirmation, permissions, logging) and dashboard stats.

**End-to-end (Playwright):** start backend + `npm run dev`, then
`cd frontend && npx playwright install chromium && npm run e2e`.

## 8. Design notes and limitations (be ready to explain these)

* Events store `start_time`/`end_time` (UTC) instead of separate date and time, which makes overlap detection exact.
  Times are shown in `APP_TIMEZONE` (default Asia/Kolkata).
* `DELETE /api/events/{id}` cancels (soft delete) and releases registrations; history is preserved.
* Public sign-up always creates a USER. Promote admins from *User management* or the seed script.
* Chat is request/response (not token streaming); the UI shows a working indicator, then the full tool trace.
* No waiting list, email notifications or payments (listed as future enhancements in the roadmap).
* Observability is database logs + the admin page; OpenTelemetry/LangSmith are not wired in.
* Change `JWT_SECRET` and DB credentials before any real deployment.

## 9. Roadmap coverage

Weeks 1-8 deliverables map to: requirements/ER/API (this README + migration), backend foundation, agent foundation,
event operations agent, RAG, agent + RAG routing, frontend + observability, testing + Docker. Items not
verified in the build environment are listed in the delivery notes.
