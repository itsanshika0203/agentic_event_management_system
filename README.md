# Smart Event Management

Next.js and FastAPI application for managing events, venues, and registrations. The LangGraph assistant uses the same operations as the UI and retrieves answers from indexed policy PDFs. Admins can inspect agent runs and tool calls.

## Run locally with Docker Compose

1. Copy `.env.example` to `.env`. Set a unique hexadecimal `POSTGRES_PASSWORD`, a random `JWT_SECRET`, and a strong `SEED_ADMIN_PASSWORD`. The initial admin email is `admin@example.com`.
2. Set `OPENROUTER_API_KEY` for chat. The default `OPENROUTER_MODEL` is `openai/gpt-4o-mini`. If you choose another model, use its OpenRouter ID and check that it supports tool calling. Policy indexing and retrieval use local feature hashing by default. `OPENAI_API_KEY` is optional for embeddings.
3. Start and seed the application:

   ```shell
   docker compose up --build -d
   docker compose exec backend python -m app.seed_demo
   ```

4. Open `http://localhost:3000`. Register a regular user to try the participant workflow. Use the seeded admin account for event management and Agent Activity.

The seed command populates five venues and twelve upcoming events, then indexes the bundled policy PDFs. Rerun it to fill out an earlier demo database or after changing the embedding provider. Existing events on the same date are kept, and conflicting slots are skipped. Enter event and venue availability times in UTC. Events default to 60 minutes, and the event form accepts durations up to 24 hours.

## Demo

1. Sign in as a regular user and open **AI Assistant**.
2. Ask for the AI workshop this weekend, then ask to register for it.
3. Ask what the cancellation policy says and check the cited document.
4. Verify the registration in **My Registrations**. Sign in as an admin to see the assistant's tool calls in **Agent Activity**.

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

The model calls dominate: the agent loop makes one LLM call per step, so multi-step requests (search, check availability, register) take several sequential calls. Measure first, then reduce the number of LLM calls, run independent tool calls in parallel, keep the system prompt prefix stable so provider prompt caching applies, and use a smaller model for simple turns. The guardrails themselves take about 20 ms per check. The rails load at app startup, not on the first chat request.

## Tests

From `backend`, install `requirements.txt` with Python 3.12 plus `pytest` and `httpx`, then run `python -m pytest -q` (Python 3.10 or newer is required by `nemoguardrails`). The tests use scripted model replies and exercise the real event and registration services. From `frontend`, run `npm ci`, `npm run typecheck`, and `npm test`. The Playwright suite uses mock mode for browser checks.
