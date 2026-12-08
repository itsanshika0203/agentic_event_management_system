"""Run logging hooks. Records exactly what the guide lists: run id, user id,
timestamp, request, intent, tool selected, tool input/output, latency, errors,
final response. LoggingRunLogger logs via stdlib logging and keeps a bounded
in-memory copy. In week 7 add a DbRunLogger (same protocol) that writes
agent_runs / tool_calls using Member 1's tables."""
import logging
import threading
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Protocol

log = logging.getLogger("agent")


@dataclass
class RunRecord:
    run_id: str
    session_id: str
    user_id: int | None
    request: str
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    intent: str | None = None
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    final_response: str | None = None
    latency_ms: int | None = None


class RunLogger(Protocol):
    def start_run(self, run_id: str, session_id: str, user_id: int | None, request: str) -> None: ...
    def log_intent(self, run_id: str, intent: str) -> None: ...
    def log_tool_call(self, run_id: str, record: dict[str, Any]) -> None: ...
    def finish_run(self, run_id: str, final_response: str, errors: list[str], latency_ms: int) -> None: ...


class LoggingRunLogger:
    def __init__(self, keep: int = 1000) -> None:
        self.runs: "OrderedDict[str, RunRecord]" = OrderedDict()
        self._keep = keep
        self._lock = threading.Lock()

    def start_run(self, run_id, session_id, user_id, request):
        with self._lock:
            self.runs[run_id] = RunRecord(run_id, session_id, user_id, request)
            while len(self.runs) > self._keep:
                self.runs.popitem(last=False)
        log.info("agent_run_start run_id=%s user_id=%s", run_id, user_id)

    def log_intent(self, run_id, intent):
        if run_id in self.runs:
            self.runs[run_id].intent = intent

    def log_tool_call(self, run_id, record):
        if run_id in self.runs:
            self.runs[run_id].tool_calls.append(record)
        level = logging.INFO if record.get("status") == "ok" else logging.WARNING
        log.log(level, "agent_tool_call run_id=%s tool=%s status=%s code=%s latency_ms=%s",
                run_id, record.get("tool"), record.get("status"), record.get("code"), record.get("latency_ms"))

    def finish_run(self, run_id, final_response, errors, latency_ms):
        rec = self.runs.get(run_id)
        if rec:
            rec.final_response, rec.errors, rec.latency_ms = final_response, list(errors), latency_ms
        if errors:
            log.error("agent_run_errors run_id=%s errors=%s", run_id, errors)
        log.info("agent_run_end run_id=%s latency_ms=%s", run_id, latency_ms)


class DatabaseRunLogger:
    def start_run(self, run_id, session_id, user_id, request):
        from app.core.database import SessionLocal
        from app.services.observability_service import record_agent_run

        with SessionLocal() as db:
            record_agent_run(db, run_id=run_id, session_id=session_id, user_id=user_id, request=request)
            db.commit()

    def log_intent(self, run_id, intent):
        from app.core.database import SessionLocal
        from app.models import AgentRun

        with SessionLocal() as db:
            db.get(AgentRun, run_id).intent = intent
            db.commit()

    def log_tool_call(self, run_id, record):
        from app.core.database import SessionLocal
        from app.services.observability_service import record_tool_call

        with SessionLocal() as db:
            record_tool_call(db, run_id=run_id, tool=record["tool"], input=record["input"],
                             output=record["output"] or {},
                             status="pending" if record["status"] == "confirmation_required" else record["status"],
                             latency_ms=record["latency_ms"], started_at=datetime.now(timezone.utc))
            db.commit()

    def finish_run(self, run_id, final_response, errors, latency_ms):
        from app.core.database import SessionLocal
        from app.services.observability_service import finish_agent_run

        with SessionLocal() as db:
            finish_agent_run(db, run_id=run_id, status="error" if errors else "ok",
                             latency_ms=latency_ms, final_response=final_response, error="; ".join(errors) or None)
            db.commit()
