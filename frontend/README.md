# EventIQ Frontend (Member 4 — Next.js + Tailwind CSS)

Frontend application for the **SmartEvent Platform (EventIQ)** built with Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, and shadcn/ui.

## Pages & Routes

| Route | Access | Description |
| --- | --- | --- |
| `/` | Public | Marketing landing page with live upcoming event tiles (`GET /api/events/public`) and a **"View more events"** link to sign in / browse all events |
| `/login` | Public | Email/password login form (`POST /api/auth/login`) with `?next=` redirect support |
| `/register` | Public | Account creation form (`POST /api/auth/register`) |
| `/dashboard` | Logged-in | KPI statistic cards, upcoming events, and registration summary (`GET /api/dashboard/stats`) |
| `/events` | Logged-in | Searchable, filterable event catalog (grid/table views, pagination, admin create/edit/cancel) |
| `/events/[id]` | Logged-in | Event detail view with venue, capacity, poster, register/cancel actions, and admin controls |
| `/venues` | Logged-in | Venue list with capacity, location, availability check, and admin create/edit |
| `/registrations` | Logged-in | User's own registrations (plus per-event registration roster for admins) |
| `/ai-assistant` | Logged-in | Conversational AI assistant (`POST /api/chat`) with Markdown/table rendering, session persistence, and expandable tool-call inspection |
| `/admin/users` | `ADMIN` | User directory and role management (`GET /api/admin/users`) |
| `/admin/agent-activity` | `ADMIN` | Agent run & tool-call observability table (`GET /api/admin/agent-runs`) |

## Local Setup

1. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```

2. Create `frontend/.env.local`:
   - **Mock mode** (no backend required):
     ```env
     NEXT_PUBLIC_USE_MOCK=true
     NEXT_PUBLIC_API_URL=/api
     ```
   - **Real backend mode** (FastAPI running on `http://127.0.0.1:8000`):
     ```env
     NEXT_PUBLIC_USE_MOCK=false
     NEXT_PUBLIC_API_URL=/api
     BACKEND_URL=http://127.0.0.1:8000
     ```

3. Start the dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Checks Before Opening a PR

```bash
cd frontend
npm run typecheck
npm run lint
npm run test
npm run build        # requires network access for next/font/google (Geist)
npx playwright test  # requires app server running
```

## Team Handoff Notes (Backend / Team Lead)

- **API client**: All requests go through [`lib/api.ts`](lib/api.ts) with JWT injection and `{ detail, code }` error handling, and mock implementations in [`lib/mock/index.ts`](lib/mock/index.ts).
- **Public landing-page events (`GET /api/events/public`)**:
  - The `/` landing page calls `GET /api/events/public?limit=4` (no `Authorization` header) to render upcoming `SCHEDULED` event tiles without requiring login.
  - Expected response: `200 OK` with `EventOut[]` (same shape as `GET /api/events` items, with `my_registration_status: null`).
  - If the backend does not expose `GET /api/events/public` yet, the landing page automatically falls back to `mockApi.events.listPublic(4)` so the UI never breaks.
- **Poster uploads**: Event creation/editing supports poster/thumbnail image uploads; ensure backend payload/image limits match if uploading large posters.
