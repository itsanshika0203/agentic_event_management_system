# Member 3 - AI Agent, Tools and Chat API

## Files (all inside my own folders)
```
backend/app/
  agent/   state.py  prompts.py  llm.py  nodes.py  graph.py  memory.py  runlog.py  runner.py  schemas.py
  tools/   base.py  schemas.py  services.py  registry.py  event_tools.py  registration_tools.py
           venue_tools.py  policy_tools.py
  api/chat.py
  core/config.py        (ADD only the Member-3 fields to the shared file)
backend/tests/agent/    test_agent_tools.py  test_agent_flows.py  test_agent_chat_api.py
```
Shared-file lines to add (one line each, never reformat):
- `app/main.py`: `from app.api.chat import router as chat_router` and `app.include_router(chat_router)`
- `pyproject.toml`: `uv add langgraph openai pydantic-settings` and `uv add --dev pytest httpx`
- `.env.example`: contents of `.env.example.member3`

## Agent loop (graph.py)
```
START -> resolve_pending -> (handled? -> finalize)
                         -> classify -> decide(LLM) -> tools? -> execute_tools -> decide ...
                                                  \-> finalize -> END
```
* `resolve_pending`: a previous "are you sure?" is answered by the next message (yes/no).
* `decide`: LLM picks tool calls or writes the final answer. Max `AGENT_MAX_STEPS` LLM calls per request.
* `execute_tools`: role check -> Pydantic validation -> service call (limited retries) -> result back to LLM.

## Safety rules and where they are enforced
| Rule | Where |
|---|---|
| user id / role only from JWT | `api/chat.py` -> `ToolContext`; tool schemas use `extra="forbid"` so the model cannot pass `user_id` |
| only ADMIN creates/updates/cancels events | `Tool.roles` checked in `run_tool` (+ hidden from USER's tool list) |
| confirm before cancelling | `Tool.destructive`; real "yes" needed in the NEXT message (`resolve_pending`), the LLM cannot confirm for itself |
| invalid arguments | Pydantic in `run_tool` -> clear error, LLM may correct and retry |
| failing tool never crashes | `run_tool` catches everything; internal details are logged, not shown |
| transient failures | `TransientToolError`/`TimeoutError`/`ConnectionError` retried `TOOL_MAX_RETRIES` times |
| loops | step limit; recursion limit |
| prompt injection | prompt says tool/policy text is data; no tool can do more than its role allows anyway |

## Tool specification (week 1 deliverable)
| Tool | Inputs | Output | Errors | Service called | Roles |
|---|---|---|---|---|---|
| search_events | keyword?, date_from?, date_to?, venue_id?, status? | {count, events[], truncated} | invalid_arguments | search_events (M2) | all |
| get_event_details | event_id | event dict (+registered_count) | event_not_found | get_event (M2) | all |
| check_venue_availability | venue_id, start, end | {available, conflicts[]} | venue_not_found, invalid_arguments | check_venue_availability (M2) | all |
| register_participant | event_id | {event_id, status} | already_registered, event_full, event_not_open, event_not_found | register (M1) | USER |
| cancel_registration | event_id (confirm) | {event_id, status} | not_registered | cancel_registration (M1) | USER |
| create_event | title, description?, date, time, venue_id, capacity | event dict | forbidden, venue_not_found, overlap | create_event (M2) | ADMIN |
| update_event | event_id + >=1 field | event dict | forbidden, event_not_found | update_event (M2) | ADMIN |
| cancel_event | event_id (confirm) | event dict | forbidden, event_not_found | cancel_event (M2) | ADMIN |
| search_event_policy | query, top_k=4 | {chunks[{text, source}], found} | - | search_event_policy (M2, week 6) | all |

## What I need from the others (stubbed until then)
`get_current_user` (M1, week 2): I import it from `app.core.security` and use `.id` and `.role`.
Service names/modules are ASSUMED in `RealServices` (tools/services.py). If yours differ, change only that class.
Questions for them: do service functions take a DB session? what exception classes do they raise
(I read `.detail` and optional `.code`, like FastAPI's HTTPException)? is `register` returning a dict/model?

## API contract (Member 4)
`POST /api/chat`  request `{message, session_id?}`  ->  `{reply, steps[{tool,input,status,summary,latency_ms}], run_id, session_id}`.
Keep sending `session_id` back for follow-ups ("register me for that one") and for yes/no confirmations.
Not logged in -> 401 from Member 1's dependency (error format `{detail, code}`).

## Run it
```
cd backend
uv add langgraph openai pydantic-settings
uv add --dev pytest httpx
pytest tests/agent -q          # no API key needed (LLM is scripted)
USE_STUB_SERVICES=true uvicorn app.main:app --reload   # with LLM_API_KEY in your local .env
```
Try with the stub data: "Find an AI workshop this weekend" -> "Register me for it" -> "What is the cancellation policy?" -> "Cancel my registration" -> "yes".

## Roadmap (guide weeks) and status
- W1 tool spec: this file. W2 hello-world + mocked LLM: done (ScriptedLLM). W3 graph + 3 tools + /api/chat: done.
- W4 other tools, roles, confirmation, retries, multi-step test: done (against stubs).
- W5 session memory: `InMemorySessionStore` done; swap in a DB store using `agent_sessions` (same `SessionStore` protocol).
- W6 policy tool + routing: done against the stub; real RAG when Member 2 delivers.
- W7 logging: `LoggingRunLogger` done; add `DbRunLogger` writing `agent_runs`/`tool_calls` once Member 1 agrees columns.
- W8 prompt tuning in `prompts.py`, run the Friday demo script above with the real LLM.

## Known limits / honest notes
* I could not run the tests in my sandbox (no internet, so no LangGraph/FastAPI). The code compiles and the intent
  rules were checked in isolation; run `pytest tests/agent` first and send me any failure output.
* Memory is in-process: with several uvicorn workers use the DB store.
* "this weekend" is resolved by the LLM from today's date in the system prompt; check it in the demo.
* Intent is a hint for logs; the LLM chooses tools. A wrong hint cannot cause a wrong action.
