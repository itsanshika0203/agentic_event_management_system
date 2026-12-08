import logging
import time
import uuid

from sqlalchemy.orm import Session

from app.models import AgentRun, ToolCall

log = logging.getLogger("agent")


def new_run(db: Session, session_id: str, user_id: int, request: str, provider: str) -> AgentRun:
    run = AgentRun(id=str(uuid.uuid4()), session_id=session_id, user_id=user_id, request=request,
                   status="RUNNING", provider=provider)
    db.add(run)
    db.commit()
    return run


def record_tool_call(db: Session, run_id: str, sequence: int, name: str, tool_input: dict,
                     output: dict | None, status: str, latency_ms: int, error: str | None = None) -> None:
    db.add(ToolCall(run_id=run_id, sequence=sequence, name=name, input=tool_input, output=output,
                    status=status, latency_ms=latency_ms, error=error))
    db.commit()
    log.info("run=%s tool=%s status=%s latency=%dms", run_id, name, status, latency_ms)


def finish_run(db: Session, run: AgentRun, started: float, intent: str | None, final: str | None,
               status: str, error: str | None = None) -> None:
    run.intent, run.final_response, run.status, run.error = intent, final, status, error
    run.latency_ms = int((time.perf_counter() - started) * 1000)
    db.commit()
    log.info("run=%s intent=%s status=%s latency=%dms", run.id, intent, status, run.latency_ms)
