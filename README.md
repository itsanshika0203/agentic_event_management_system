# EventIQ | Agentic AI Smart Event Management

EventIQ helps organizers schedule events and manage venues, and gives participants two ways to find and register for an event: the web interface and a conversational AI assistant. The assistant uses the same backend services as the web interface, so chat actions update the same event and registration records.

## What you can do

| Role | Workflows |
| --- | --- |
| Participant | Create an account, browse and filter events, check venue availability, register or cancel, and see bookings in **My Registrations**. |
| Admin | Create, edit, and cancel events, manage venues and user roles, view registration lists, and inspect assistant runs in **Agent Activity**. |
| AI assistant | Search for events, check availability, register the signed-in user, and answer policy questions using indexed documents. The assistant checks permissions before executing tools and asks for confirmation before cancellation. |

Event scheduling checks for overlapping bookings and limits event capacity to the venue's capacity. Registration checks prevent duplicate bookings and enforce capacity. The dashboard summarizes events and registrations, and the activity view shows tool calls, errors, and latency.

## How it works

```mermaid
flowchart LR
  UI["Next.js web app"] --> API["FastAPI"]
  API --> Services["Event, venue, and registration services"]
  API --> Agent["LangGraph assistant"]
  Agent --> Model["OpenRouter chat model"]
  Agent --> Services
  Agent --> Retrieval["Policy retrieval"]
  Services --> DB["PostgreSQL + pgvector"]
  Retrieval --> DB
  Agent --> DB
```

The backend derives the user's identity and role from the signed-in session. LangGraph selects tools, application services enforce the business rules, and PostgreSQL stores records, assistant conversations, and activity. The knowledge pipeline extracts and indexes the bundled policy PDFs. Local feature hashing powers retrieval by default. OpenAI embeddings are available as a separate option.

## Tech stack

| Layer | Technologies | Role in EventIQ |
| --- | --- | --- |
| Web app | Next.js App Router, React, TypeScript | Renders the event catalog, registration screens, admin dashboards, and assistant chat. |
| UI and data fetching | Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod | Styles the interface, caches API data, and validates forms and API responses. |
| API and authentication | Python 3.12, FastAPI, Uvicorn, Pydantic, PyJWT, Argon2 via pwdlib | Serves the REST API, validates requests, issues JWTs, hashes passwords, and enforces participant and admin permissions. |
| Database and migrations | PostgreSQL, SQLAlchemy, psycopg, Alembic | Persists events, venues, registrations, users, and agent activity. Alembic applies schema changes. |
| AI assistant | LangGraph, OpenRouter, OpenAI Python SDK | LangGraph manages the conversation and calls tools. The SDK sends chat requests to OpenRouter, which routes them to the configured model. |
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
   | `OPENROUTER_MODEL` | Defaults to `openai/gpt-4o-mini` through OpenRouter. Choose a model that supports tool calling if you override it. |
   | `OPENAI_API_KEY` | Optional key for policy embeddings. Leave blank to use local embeddings. |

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

The seed command adds five venues, twelve upcoming events, and six policy documents. You can run it again. It keeps existing events for the same date and skips conflicting venue slots. Enter event and availability times in UTC.

### Troubleshooting

| If you see | Check |
| --- | --- |
| Docker engine connection error | Start Docker Desktop and wait for its engine to be ready. |
| Empty event or venue lists | Run the seed command after the backend is healthy. |
| Chat reports that the assistant is unavailable | Check the OpenRouter key and model in `.env`, then run `docker compose up -d --no-deps backend` to load the updated configuration. |
| The backend fails to start | Run `docker compose logs backend` to check the migration or database error. |

## Walk through the MVP

1. Sign in as a participant, open **AI Assistant**, and ask **“Find an AI workshop this weekend.”**
2. Ask **“How many spots are left, and can you register me for it?”** Check the booking in **My Registrations**.
3. Ask **“What is the cancellation policy?”** Check that the answer names the policy document it used.
4. Ask to cancel the registration and confirm when prompted. Verify the updated status in **My Registrations**.
5. Sign in as an admin. Use **Agent Activity** to inspect the run and its tool calls. In **Venues**, check a time window that overlaps an existing event.

## Tests and project status

- **Backend** — From `backend` with Python 3.12, run `python -m pip install -r requirements.txt pytest httpx`, then `python -m pytest -q`. The tests exercise event scheduling, registrations, and the assistant with scripted model replies. CI also applies migrations and tests pgvector retrieval on PostgreSQL.
- **Frontend** — From `frontend`, run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`. For desktop and mobile browser coverage, run `npx playwright install chromium` followed by `npm run e2e`. Browser tests use mock data.

The MVP has been merged into `main`. Backend and frontend checks passed for the integration. Live tool calling through OpenRouter still needs a smoke test with a configured key, and cloud deployment is pending.

## Repository layout

| Path | Contents |
| --- | --- |
| [`frontend/`](frontend/) | Next.js pages, dashboards, forms, and assistant UI |
| [`backend/app/api/`](backend/app/api/) | FastAPI routes, authentication, and admin endpoints |
| [`backend/app/agent/`](backend/app/agent/) and [`backend/app/tools/`](backend/app/tools/) | LangGraph workflow, chat model client, and role-checked tools |
| [`backend/app/rag/`](backend/app/rag/) and [`backend/documents/`](backend/documents/) | Document ingestion, embeddings, retrieval, and sample policies |
| [`backend/migrations/`](backend/migrations/) | Alembic schema migrations |
| [`compose.yaml`](compose.yaml) | Local database, backend, and frontend services |

## Contributions

- **Anshika Agrawal ([@itsanshika0203](https://github.com/itsanshika0203)) — MVP integration.** Brought the frontend into `main` and integrated the event and venue APIs, LangGraph tools, and policy retrieval with the shared backend and UI. Added the verification workflows, Docker setup, demo catalog, OpenRouter configuration, and project documentation. [PR #3](https://github.com/itsanshika0203/agentic_event_management_system/pull/3) · [PR #6](https://github.com/itsanshika0203/agentic_event_management_system/pull/6) · [PR #7](https://github.com/itsanshika0203/agentic_event_management_system/pull/7)
- **Shravan Kumar [@shravan0106](https://github.com/shravan0106) — Backend foundation.** Restored the FastAPI backend covering authentication, roles, participant registration, and the dashboard and observability APIs. [PR #4](https://github.com/itsanshika0203/agentic_event_management_system/pull/4)
- **Akash Patil [@patilakashpatil09-collab](https://github.com/patilakashpatil09-collab) — Events, venues, and policy retrieval.** Contributed event and venue models and services, availability rules, seed data, and the policy PDFs and retrieval pipeline incorporated during integration. [PR #1](https://github.com/itsanshika0203/agentic_event_management_system/pull/1)
- **Avni Tiwari[@avnitiwari200625-hue](https://github.com/avnitiwari200625-hue) — LangGraph assistant.** Contributed the agent graph, nine tools, chat API, role and confirmation checks, and agent tests. [PR #5](https://github.com/itsanshika0203/agentic_event_management_system/pull/5)
- **Ashfin Ashfi[@ashfinashfi](https://github.com/ashfinashfi) — Frontend.** Contributed the Next.js application, mock API workflows, frontend checks, and sample environment configuration. [PR #2](https://github.com/itsanshika0203/agentic_event_management_system/pull/2)
