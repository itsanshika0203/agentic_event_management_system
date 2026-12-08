# Smart Event Management

Next.js and FastAPI application for managing events, venues, and registrations. The LangGraph assistant uses the same operations as the UI and retrieves answers from indexed policy PDFs. Admins can inspect agent runs and tool calls.

## Run locally with Docker Compose

1. Copy `.env.example` to `.env`. Set a unique hexadecimal `POSTGRES_PASSWORD`, a random `JWT_SECRET`, and a strong `SEED_ADMIN_PASSWORD`. The initial admin email is `admin@example.com`.
2. Set `LLM_API_KEY` for chat. To use another OpenAI-compatible provider, set `LLM_BASE_URL` and `LLM_MODEL` as well. Set `OPENAI_API_KEY` before indexing to use OpenAI embeddings. Otherwise, indexing and retrieval use local feature hashing.
3. Start and seed the application:

   ```shell
   docker compose up --build -d
   docker compose exec backend python -m app.seed_demo
   ```

4. Open `http://localhost:3000`. Register a regular user to try the participant workflow. Use the seeded admin account for event management and Agent Activity.

The seed command creates a demo workshop and indexes the bundled policy PDFs. Rerun it after changing the embedding provider so existing documents are reindexed with the chosen model. Enter event and venue availability times in UTC. Events default to 60 minutes, and the event form accepts durations up to 24 hours.

## Demo

1. Sign in as a regular user and open **AI Assistant**.
2. Ask for the AI workshop this weekend, then ask to register for it.
3. Ask what the cancellation policy says and check the cited document.
4. Verify the registration in **My Registrations**. Sign in as an admin to see the assistant's tool calls in **Agent Activity**.

## Tests

From `backend`, install `requirements.txt` with Python 3.12 plus `pytest` and `httpx`, then run `python -m pytest -q`. The tests use scripted model replies and exercise the real event and registration services. From `frontend`, run `npm ci`, `npm run typecheck`, and `npm test`. The Playwright suite uses mock mode for browser checks.
