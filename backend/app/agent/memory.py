"""Session memory. InMemorySessionStore works now; a DB-backed store that
writes agent_sessions (week 5, columns from Member 1) implements the same
SessionStore protocol, so nothing else changes."""
import threading
import uuid
from dataclasses import dataclass, field
from typing import Any, Protocol

MAX_HISTORY = 20  # messages kept per session


@dataclass
class SessionData:
    session_id: str
    user_id: int
    history: list[dict[str, Any]] = field(default_factory=list)  # user/assistant text only
    context: dict[str, Any] = field(default_factory=dict)        # e.g. recent_events
    pending_action: dict[str, Any] | None = None                 # awaiting yes/no


class SessionStore(Protocol):
    def get_or_create(self, session_id: str | None, user_id: int) -> SessionData: ...
    def save(self, session: SessionData) -> None: ...


class InMemorySessionStore:
    def __init__(self) -> None:
        self._data: dict[str, SessionData] = {}
        self._lock = threading.Lock()

    def get_or_create(self, session_id, user_id):
        with self._lock:
            s = self._data.get(session_id) if session_id else None
            # A session id belonging to someone else is never reused.
            if s is None or s.user_id != user_id:
                s = SessionData(session_id=uuid.uuid4().hex, user_id=user_id)
                self._data[s.session_id] = s
            return s

    def save(self, session):
        session.history = session.history[-MAX_HISTORY:]
        with self._lock:
            self._data[session.session_id] = session


class DatabaseSessionStore:
    def get_or_create(self, session_id, user_id):
        from app.core.database import SessionLocal
        from app.models import AgentSession

        with SessionLocal() as db:
            stored = db.get(AgentSession, session_id) if session_id else None
            if stored is not None and stored.user_id == user_id:
                return SessionData(stored.session_id, user_id, **stored.memory)
            session = SessionData(uuid.uuid4().hex, user_id)
            db.add(AgentSession(session_id=session.session_id, user_id=user_id))
            db.commit()
            return session

    def save(self, session):
        from app.core.database import SessionLocal
        from app.models import AgentSession

        with SessionLocal() as db:
            stored = db.get(AgentSession, session.session_id)
            stored.memory = {
                "history": session.history[-MAX_HISTORY:],
                "context": session.context,
                "pending_action": session.pending_action,
            }
            db.commit()
