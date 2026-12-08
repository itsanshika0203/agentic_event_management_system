import functools
from typing import Any, Callable

from app.agent.context import AgentContext
from app.core.timeutil import fmt_local
from app.services.common import ServiceError


def compact_event(e: dict) -> dict:
    """Small, LLM-friendly view of an event (no internal fields)."""
    desc = e["description"] or ""
    return {
        "id": e["id"], "title": e["title"], "category": e["category"], "status": e["status"],
        "start": fmt_local(e["start_time"]), "start_iso": e["start_time"].isoformat(),
        "end_iso": e["end_time"].isoformat(), "venue": e["venue_name"], "venue_id": e["venue_id"],
        "capacity": e["capacity"], "registered": e["registered_count"], "spots_left": e["spots_left"],
        "description": desc[:220] + ("…" if len(desc) > 220 else ""),
    }


def remember_events(ctx: AgentContext, ids: list[int]) -> None:
    ctx.recent_event_ids = [i for i in ids][:8]


def safe(fn: Callable[..., dict]) -> Callable[..., dict]:
    """Business-rule errors become structured tool results the agent can reason about."""
    @functools.wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> dict:
        try:
            return fn(*args, **kwargs)
        except ServiceError as exc:
            return {"ok": False, "error": exc.message, "code": exc.code}
        except ValueError as exc:  # bad date formats etc.
            return {"ok": False, "error": f"Invalid input: {exc}", "code": "validation"}
    return wrapper
