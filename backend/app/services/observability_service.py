from sqlalchemy.orm import Session

from app.models import AgentRun, AgentSession, ToolCall


def start_agent_session(db: Session, user_id: int, session_id: str | None = None) -> AgentSession:
    """Create/reuse a user's agent session; caller owns transaction commit."""
    session = db.get(AgentSession, session_id) if session_id else None
    if session is not None:
        if session.user_id != user_id:
            raise ValueError("Agent session does not belong to this user")
        return session
    session = AgentSession(user_id=user_id, **({"session_id": session_id} if session_id else {}))
    db.add(session)
    db.flush()
    return session


def record_agent_run(db: Session, *, run_id: str, session_id: str, user_id: int, request: str, intent: str | None = None) -> AgentRun:
    run = AgentRun(run_id=run_id, session_id=session_id, user_id=user_id, request=request, intent=intent, status="running")
    db.add(run)
    db.flush()
    return run


def record_tool_call(db: Session, *, run_id: str, tool: str, input: dict, output: dict | str, status: str, latency_ms: float, started_at) -> ToolCall:
    call = ToolCall(run_id=run_id, tool=tool, input=input, output=output, status=status, latency_ms=latency_ms, started_at=started_at)
    db.add(call)
    return call


def finish_agent_run(db: Session, *, run_id: str, status: str, latency_ms: float, final_response: str | None, error: str | None = None) -> AgentRun:
    run = db.get(AgentRun, run_id)
    if run is None:
        raise ValueError("Agent run not found")
    run.status, run.latency_ms, run.final_response, run.error = status, latency_ms, final_response, error
    return run
