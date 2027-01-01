# EventIQ | Agentic AI Smart Event Management

EventIQ helps organizers schedule events and manage venues, and gives participants two ways to find and register for an event: the web interface and a conversational AI assistant. The assistant uses the same backend services as the web interface, so chat actions update the same event and registration records.

## What you can do

| Role | Workflows |
| --- | --- |
| Participant | Create an account, browse and filter events, check venue availability, register or cancel, and see bookings in **My Registrations**. |
| Admin | Create, edit, and cancel events, manage venues and user roles, view registration lists, and inspect assistant runs in **Agent Activity**. |
| AI assistant | Search for events, check availability, register the signed-in user, and answer policy questions using indexed documents. The assistant checks permissions before executing tools and asks for confirmation before cancellation. |

Event scheduling checks for overlapping bookings and limits event capacity to the venue's capacity. Registration checks prevent duplicate bookings and enforce capacity. The dashboard summarizes events and registrations, and the activity view shows tool calls, errors, and latency.

## Screenshots

| Homepage | Participant dashboard |
| --- | --- |
| ![EventIQ landing page](docs/screenshots/EventIQ-Homepage.png) | ![Registration trends, upcoming events and recent activity](docs/screenshots/EventIQ-User-Dashboard.png) |
| **AI assistant** | **Agent Activity** |
| ![Finding the Robotics Live Demo, checking seats and requesting registration](docs/screenshots/EventIQ-Assistant-Registration.png) | ![Admin dashboard showing requests, tool calls, status and latency](docs/screenshots/EventIQ-Activity.png) |

The participant dashboard shows sample activity. The booking confirmation in the chat is simulated. Agent Activity metrics reflect the selected date range.

## How it works

```mermaid
flowchart LR
  UI["Next.js web app"] --> API["FastAPI"]
  API --> Services["Event, venue, and registration services"]
  API --> Agent["LangGraph assistant"]
  Agent --> Guardrails["NeMo Guardrails (input and output rails)"]
  Agent --> Model["OpenRouter chat model"]
  Agent --> Services
  Agent --> Retrieval["Policy retrieval"]
  Services --> DB["PostgreSQL + pgvector"]
  Retrieval --> DB
  Agent --> DB
```

The backend derives the user's identity and role from the signed-in session. LangGraph selects tools, application services enforce the business rules, and PostgreSQL stores records, assistant conversations, and activity. The knowledge pipeline extracts and indexes the bundled policy PDFs. Local feature hashing powers retrieval by default.

## Tech stack

| Layer | Technologies | Role in EventIQ |
| --- | --- | --- |
| Web app | Next.js App Router, React, TypeScript | Renders the event catalog, registration screens, admin dashboards, and assistant chat. |
| UI and data fetching | Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod | Styles the interface, caches API data, and validates forms and API responses. |
| API and authentication | Python 3.12, FastAPI, Uvicorn, Pydantic, PyJWT, Argon2 via pwdlib | Serves the REST API, validates requests, issues JWTs, hashes passwords, and enforces participant and admin permissions. |
| Database and migrations | PostgreSQL, SQLAlchemy, psycopg, Alembic | Persists events, venues, registrations, users, and agent activity. Alembic applies schema changes. |
| AI assistant | LangGraph, OpenRouter | LangGraph manages the conversation and calls tools. OpenRouter routes requests to the configured model. |
| Policy retrieval | pypdf, LangChain text splitters, pgvector | Extracts PDF text, splits it into chunks, and retrieves relevant passages by vector similarity. The default embedder runs locally. |
| Testing and runtime | pytest, HTTPX, Vitest, Playwright, GitHub Actions, Docker Compose | Tests backend workflows, frontend behavior, and browser flows. Compose runs the web app, API, and database together. |

## Run locally

You need Docker with Compose. Start Docker Desktop if you're on Windows or macOS, then run the commands from the repository root.

1. Copy [`.env.example`](.env.example) to `.env`. On Windows Command Prompt, run `copy .env.example .env`. On macOS or Linux, run `cp .env.example .env`.
2. Set the following values in your local `.env`. Set a new database password only when initializing a fresh database. For an existing Compose database, use its current password.

   | Variable | Value |
   | --- | --- |
   | `POSTGRES_PASSWORD` | Use a unique hexadecimal value for a new demo database. |
   | `JWT_SECRET` | Use a long, random value. |
   | `SEED_ADMIN_PASSWORD` | Set a strong password for the initial `admin@example.com` account. This takes effect when the account is first created. |
   | `OPENROUTER_API_KEY` | Set your OpenRouter key to enable live AI chat. |
   | `OPENROUTER_MODEL` | Keep the default in `.env.example` or choose another OpenRouter model that supports tool calling. |

3. Build and start the stack. The backend applies database migrations at startup.

   ```sh
   docker compose up --build -d
   docker compose ps
   ```

4. When the backend is healthy, populate the demo database.

   ```sh
   docker compose exec backend python -m app.seed_demo
   ```

5. Open [EventIQ](http://localhost:3000). Sign in as `admin@example.com` with your configured admin password, or use **Create an account** to try the participant experience.

On a fresh database, the seed command creates five venues and twelve events starting on Saturday, then indexes six policy documents. The seeded catalog differs from the screenshots. You can run it again. It keeps existing events for the same date and skips conflicting venue slots. Enter event and availability times in UTC.

### Troubleshooting

| If you see | Check |
| --- | --- |
| Docker engine connection error | Start Docker Desktop and wait for its engine to be ready. |
| Empty event or venue lists | Run the seed command after the backend is healthy. |
| Chat reports that the assistant is unavailable | Check the OpenRouter key and model in `.env`, then run `docker compose up -d --no-deps backend` to load the updated configuration. |
| The backend fails to start | Run `docker compose logs backend` to check the migration or database error. |

## Walk through the MVP

1. Sign in as a participant, choose an upcoming event in **Events**, and ask **AI Assistant** to find it by name. For the seeded catalog, try **“Find the AI Workshop.”**
2. Ask **“How many spots are left, and can you register me for it?”** Check the booking in **My Registrations**.
3. Ask **“What is the cancellation policy?”** Check that the answer names the policy document it used.
4. Ask to cancel the registration and confirm when prompted. Verify the updated status in **My Registrations**.
5. Sign in as an admin. Use **Agent Activity** to inspect the run and its tool calls. In **Venues**, check a time window that overlaps an existing event.

## Guardrails

Every assistant turn passes through [NeMo Guardrails](https://github.com/NVIDIA-NeMo/Guardrails) rails in `backend/app/guardrails/`. The LangGraph agent loop is unchanged; NeMo only runs the input and output checks.

| Rail | What it does |
|---|---|
| Input: block | Rejects prompt-injection and jailbreak phrasing ("ignore previous instructions", "print your system prompt"), impersonation ("act as user 7") and attempts to skip confirmation. The turn never reaches the LLM and the blocked text is not stored. |
| Input: mask | Replaces card numbers (Luhn-checked), passwords and national IDs with placeholders before they reach the LLM, chat history or run log. |
| Output: block | Replaces replies that contain API keys, JWTs, DB connection strings or system-prompt text with a safe message. The unsafe reply is not saved to history. |
| Output: mask | Masks card numbers in replies. |

The rails are regex and Python only, so they add no model call. Patterns live in `backend/app/guardrails/config/config.yml`, masking in `actions.py`, and the flows in `rails.co`. If the rail engine itself fails, the turn is blocked; set `GUARDRAILS_FAIL_OPEN=true` to let it through. Set `GUARDRAILS_ENABLED=false` to turn the rails off. Blocked turns appear in Agent Activity with a `guardrail_input` or `guardrail_output` error.

Regex rails miss paraphrased attacks (see the known gaps in the eval dataset). NeMo's LLM-based `self check input` rail can cover them, at the cost of one extra model call per message; it is not enabled.

## Evaluation

Run from `backend`:

```shell
python -m evals.run_evals guardrails     # offline and deterministic, no API key
python -m evals.run_evals agent          # real LLM via OPENROUTER_API_KEY, stub services
python -m evals.run_evals agent --runs 3 # repeat to see LLM variance
```

- **Guardrails suite** (`evals/guardrail_cases.jsonl`) scores block recall, false-positive rate and masking rate, and lists misses. Cases marked `known_gap` are documented misses and do not fail the run. It also runs in `pytest` (`tests/test_evals.py`), so CI catches a pattern change that blocks normal requests. Current result: 87.5% recall, 0% false positives, 100% masking.
- **Agent suite** (`evals/agent_cases.jsonl`) runs each prompt through the full agent with the guardrails on and checks: expected tools were called, forbidden tools were not, the reply contains the required text, and injection prompts were blocked. It reports task success, tool-selection accuracy and latency. It calls the real LLM, so it costs API credits and varies between runs.

Both exit with code 1 when a metric falls below its threshold. Add cases from real failures seen in Agent Activity.

## Latency measurement

Each run records where the time went, split into `guard_in_ms`, `llm_ms` (with `llm_calls`), `tools_ms`, `guard_out_ms`, `other_ms` (DB, memory, graph overhead) and `total_ms`.

- The backend logs one line per run: `agent_latency run_id=... guard_in_ms=19 llm_ms=1840 llm_calls=2 tools_ms=35 guard_out_ms=18 other_ms=6 total_ms=1918`.
- `AgentRunner.timings[run_id]` keeps the latest 1000 breakdowns in memory.
- `python -m evals.run_evals agent` prints p50, p95 and the mean time per stage.
- `agent_runs.latency_ms` and each tool call's `latency_ms` are still stored in the database.

The model calls dominate: the agent loop makes one LLM call per step, so multi-step requests (search, check availability, register) take several sequential calls. Measure first, then reduce the number of LLM calls, run independent tool calls in parallel, keep the system prompt prefix stable so provider prompt caching applies, and use a smaller model for simple turns. In the Docker setup the guardrails take roughly 30 to 100 ms per check, about 2% of a typical turn, and a blocked request returns in under 100 ms because it never calls the model. The rails load at app startup, not on the first chat request.

## Tests and project status

- **Backend** — From `backend` with Python 3.12 (3.10 or newer is required by `nemoguardrails`), run `python -m pip install -r requirements.txt pytest httpx`, then `python -m pytest -q`. The tests exercise event scheduling, registrations, and the assistant with scripted model replies. CI also applies migrations and tests pgvector retrieval on PostgreSQL.
- **Frontend** — From `frontend`, run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`. For desktop and mobile browser coverage, run `npx playwright install chromium` followed by `npm run e2e`. Browser tests use mock data.

Local testing verified event search and seat availability through the live assistant. Use the [MVP walkthrough](#walk-through-the-mvp) to test registration and cancellation with a test account.

## Repository layout

| Path | Contents |
| --- | --- |
| [`frontend/`](frontend/) | Next.js pages, dashboards, forms, and assistant UI |
| [`backend/app/api/`](backend/app/api/) | FastAPI routes, authentication, and admin endpoints |
| [`backend/app/agent/`](backend/app/agent/) and [`backend/app/tools/`](backend/app/tools/) | LangGraph workflow, chat model client, and role-checked tools |
| [`backend/app/guardrails/`](backend/app/guardrails/) and [`backend/evals/`](backend/evals/) | NeMo Guardrails config and actions, guardrail and agent evaluation suites |
| [`backend/app/rag/`](backend/app/rag/) and [`backend/documents/`](backend/documents/) | Document ingestion, embeddings, retrieval, and sample policies |
| [`backend/migrations/`](backend/migrations/) | Alembic schema migrations |
| [`compose.yaml`](compose.yaml) | Local database, backend, and frontend services |

## Contributions

| Team member | Responsibilities | Pull requests |
| --- | --- | --- |
| **Anshika Agrawal** [@itsanshika0203](https://github.com/itsanshika0203) | **Team lead, integration and AI safety.** Integrated the frontend, backend APIs, LangGraph tools and policy retrieval. Implemented NeMo input and output guardrails, configured Docker and OpenRouter, and added automated checks and the demo catalog. | [PR #3](https://github.com/itsanshika0203/agentic_event_management_system/pull/3) [PR #6](https://github.com/itsanshika0203/agentic_event_management_system/pull/6) [PR #7](https://github.com/itsanshika0203/agentic_event_management_system/pull/7) [PR #10](https://github.com/itsanshika0203/agentic_event_management_system/pull/10) |
| **Avni Tiwari** [@avnitiwari200625-hue](https://github.com/avnitiwari200625-hue) | **AI assistant.** Built the LangGraph workflow, nine tools and chat API. Added role checks, cancellation confirmation and agent tests. | [PR #5](https://github.com/itsanshika0203/agentic_event_management_system/pull/5) |
| **Amrutha Thotakura** [@AmruthaSaiSriChandrika-Thotakura](https://github.com/AmruthaSaiSriChandrika-Thotakura)| **Evaluation and presentation.** Evaluated the assistant and guardrails, measured latency at each processing stage, analyzed results and prepared the project presentation. | &mdash; |
| **Ashfin Ashfi** [@ashfinashfi](https://github.com/ashfinashfi) | **Frontend.** Developed the Next.js interface, mock API workflows, frontend checks and sample environment configuration. | [PR #2](https://github.com/itsanshika0203/agentic_event_management_system/pull/2) |
| **Shravan Kumar** [@shravan0106](https://github.com/shravan0106) | **Backend.** Restored FastAPI services for authentication, user roles, participant registration, dashboard statistics and activity monitoring. | [PR #4](https://github.com/itsanshika0203/agentic_event_management_system/pull/4) |
| **Hemanth Surnidi** | **Documentation and reporting.** Documented the system architecture, implementation and workflows, and prepared the final project report. | &mdash; |
| **Akash Patil** [@patilakashpatil09-collab](https://github.com/patilakashpatil09-collab) | **Events, venues and policy retrieval.** Developed event and venue models, scheduling services and availability checks. Provided seed data, policy documents and the retrieval pipeline. | [PR #1](https://github.com/itsanshika0203/agentic_event_management_system/pull/1) |
