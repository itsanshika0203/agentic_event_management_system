from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.models import User

DESTRUCTIVE_TOOLS = {"cancel_event", "cancel_registration"}


@dataclass
class AgentContext:
    """Everything a tool may touch for one agent run. The LLM never sees the DB session."""
    db: Session
    user: User
    run_id: str
    session_id: str
    user_confirmed: bool = False           # did THIS user message confirm a pending action?
    pending: dict | None = None            # confirmation requested in the previous turn
    new_pending: dict | None = None        # confirmation requested during this turn
    recent_event_ids: list[int] = field(default_factory=list)  # events shown to the user (for "this workshop")
    provider: str = "offline"


def confirm_key(name: str, args: dict) -> tuple:
    return (name, int(args.get("event_id", 0) or 0))
