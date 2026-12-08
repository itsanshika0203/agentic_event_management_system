import logging
import time
import uuid

from langchain_core.messages import AIMessage, HumanMessage
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.context import AgentContext
from app.agent.graph import build_graph
from app.agent.intent import is_affirmative, is_negative
from app.core.config import settings
from app.models import AgentRun, AgentSession, ToolCall, User
from app.observability import tracker
from app.schemas.chat import ChatResponse, ToolTrace
from app.services.common import ServiceError, not_found

log = logging.getLogger("chat")
HISTORY_TURNS = 12


def list_sessions(db: Session, user: User) -> list[AgentSession]:
    return list(db.scalars(select(AgentSession).where(AgentSession.user_id == user.id)
                           .order_by(AgentSession.updated_at.desc()).limit(50)))


def get_session(db: Session, user: User, session_id: str) -> AgentSession:
    s = db.get(AgentSession, session_id)
    if not s or s.user_id != user.id:
        raise not_found("Conversation")
    return s


def delete_session(db: Session, user: User, session_id: str) -> None:
    db.delete(get_session(db, user, session_id))
    db.commit()


def _summarise(name: str, result: dict | None) -> str:
    r = result or {}
    if r.get("needs_confirmation"):
        return "Waiting for your confirmation"
    if not r.get("ok", False):
        return r.get("error", "failed")
    if name == "search_events":
        return f"{r.get('count', 0)} event(s) found"
    if name == "search_event_policy":
        return f"{r.get('count', 0)} policy passage(s) retrieved"
    if name == "check_venue_availability":
        return "available" if r.get("available") else "not available"
    return r.get("message") or "ok"


def handle_message(db: Session, user: User, message: str, session_id: str | None) -> ChatResponse:
    message = message.strip()
    if session_id:
        session = get_session(db, user, session_id)
    else:
        session = AgentSession(id=str(uuid.uuid4()), user_id=user.id, title=message[:60], messages=[], state={})
        db.add(session)
        db.commit()

    state = dict(session.state or {})
    pending = state.get("pending_confirmation")
    ctx = AgentContext(
        db=db, user=user, run_id="", session_id=session.id, pending=pending,
        user_confirmed=bool(pending and is_affirmative(message)),
        recent_event_ids=list(state.get("recent_event_ids", [])),
    )
    provider = "openai" if settings.use_openai else "offline"
    run = tracker.new_run(db, session.id, user.id, message, provider)
    ctx.run_id = run.id
    started = time.perf_counter()
    history = list(session.messages or [])

    try:
        if pending and is_negative(message):
            final, intent, traces = "Okay, I've left everything as it was.", "CONFIRMATION_DECLINED", []
            ctx.pending = None
        else:
            graph = build_graph(ctx)
            msgs = []
            for m in history[-HISTORY_TURNS:]:
                msgs.append(HumanMessage(content=m["content"]) if m["role"] == "user" else AIMessage(content=m["content"]))
            msgs.append(HumanMessage(content=message))
            out = graph.invoke(
                {"user_id": user.id, "message": message, "messages": msgs, "tool_calls": [], "tool_results": [],
                 "retrieved_documents": [], "steps": 0},
                config={"recursion_limit": settings.agent_max_steps * 3 + 6},
            )
            final, intent = out["final_response"], out.get("intent")
            traces = out.get("tool_calls", [])
        status, error = "SUCCESS", None
    except Exception as exc:  # never leak internals to the user; full detail goes to the log + agent_runs.error
        db.rollback()
        log.exception("agent run %s failed", run.id)
        final = "Sorry, something went wrong while handling that request. Please try again."
        intent, traces, status, error = "ERROR", [], "ERROR", str(exc)[:500]

    # persist conversation + state
    tool_rows = {t.sequence: t for t in db.scalars(select(ToolCall).where(ToolCall.run_id == run.id))}
    trace_out = []
    for i, t in enumerate(traces, start=1):
        row = tool_rows.get(i)
        trace_out.append(ToolTrace(
            name=t["name"], input=t["args"], status=t["status"], latency_ms=t["latency_ms"],
            summary=_summarise(t["name"], row.output if row else None)))

    needs_conf = ctx.new_pending is not None
    state["pending_confirmation"] = ctx.new_pending if needs_conf else None
    state["recent_event_ids"] = ctx.recent_event_ids
    session.state = state
    session.messages = [
        *history,
        {"role": "user", "content": message},
        {"role": "assistant", "content": final, "tools": [t.model_dump() for t in trace_out],
         "run_id": run.id, "needs_confirmation": needs_conf},
    ]
    if len(history) == 0:
        session.title = message[:60]
    db.commit()
    tracker.finish_run(db, run, started, intent, final, status, error)

    return ChatResponse(
        session_id=session.id, run_id=run.id, response=final, intent=intent, tool_calls=trace_out,
        needs_confirmation=needs_conf, latency_ms=run.latency_ms, provider=provider,
    )


def list_runs(db: Session, limit: int = 100, status: str | None = None, user_id: int | None = None) -> list[dict]:
    stmt = select(AgentRun).order_by(AgentRun.created_at.desc()).limit(limit)
    if status:
        stmt = stmt.where(AgentRun.status == status.upper())
    if user_id:
        stmt = stmt.where(AgentRun.user_id == user_id)
    out = []
    for r in db.scalars(stmt):
        out.append({
            "id": r.id, "user_id": r.user_id, "user_name": r.user.name, "request": r.request, "intent": r.intent,
            "status": r.status, "error": r.error, "final_response": r.final_response, "latency_ms": r.latency_ms,
            "provider": r.provider, "created_at": r.created_at,
            "tool_calls": [
                {"sequence": t.sequence, "name": t.name, "input": t.input, "output": t.output, "status": t.status,
                 "error": t.error, "latency_ms": t.latency_ms} for t in r.tool_calls
            ],
        })
    return out


__all__ = ["ServiceError"]
