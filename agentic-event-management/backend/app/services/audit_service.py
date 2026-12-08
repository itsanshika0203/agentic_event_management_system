from sqlalchemy.orm import Session

from app.models import AuditLog


def record(db: Session, user_id: int | None, action: str, entity_type: str,
           entity_id: int | str | None = None, details: dict | None = None, source: str = "api") -> None:
    """Adds an audit row to the current transaction (committed with the business change)."""
    db.add(AuditLog(
        user_id=user_id, action=action, entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details or {}, source=source,
    ))
