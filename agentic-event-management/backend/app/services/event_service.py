import re
from datetime import datetime

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.core.timeutil import now_utc
from app.models import Event, Registration, Venue
from app.models.event import STATUS_CANCELLED, STATUS_COMPLETED, STATUS_SCHEDULED
from app.models.registration import REG_CANCELLED, REG_CONFIRMED
from app.models.user import User
from app.schemas.event import EventCreate, EventUpdate
from app.services import audit_service, venue_service
from app.services.common import ServiceError, forbidden, not_found

STOPWORDS = {
    "a", "an", "the", "find", "search", "show", "me", "list", "any", "event", "events", "for", "in",
    "on", "at", "this", "next", "upcoming", "my", "and", "of", "to", "is", "are", "there", "available",
    "please", "get", "all", "about", "with", "whats", "what", "which", "weekend", "today", "tomorrow",
}


def _confirmed_count_subq():
    return (
        select(Registration.event_id, func.count().label("n"))
        .where(Registration.status == REG_CONFIRMED)
        .group_by(Registration.event_id)
        .subquery()
    )


def registered_count(db: Session, event_id: int) -> int:
    return db.scalar(
        select(func.count()).select_from(Registration).where(
            Registration.event_id == event_id, Registration.status == REG_CONFIRMED
        )
    ) or 0


def to_out(db: Session, event: Event, viewer: User | None = None, count: int | None = None) -> dict:
    n = registered_count(db, event.id) if count is None else count
    out = {
        "id": event.id, "title": event.title, "description": event.description, "category": event.category,
        "start_time": event.start_time, "end_time": event.end_time, "venue_id": event.venue_id,
        "venue_name": event.venue.name, "venue_location": event.venue.location, "capacity": event.capacity,
        "registered_count": n, "spots_left": max(event.capacity - n, 0), "status": event.status,
        "created_by": event.created_by, "is_registered": None,
    }
    if viewer:
        out["is_registered"] = db.scalar(
            select(func.count()).select_from(Registration).where(
                Registration.event_id == event.id, Registration.user_id == viewer.id,
                Registration.status == REG_CONFIRMED,
            )
        ) > 0
    return out


def get_event(db: Session, event_id: int, for_update: bool = False) -> Event:
    stmt = select(Event).where(Event.id == event_id)
    if for_update:
        stmt = stmt.with_for_update()
    event = db.scalar(stmt)
    if not event:
        raise not_found("Event")
    return event


def _require_admin(actor: User) -> None:
    if not actor.is_admin:
        raise forbidden("Only administrators can create, update or cancel events")


def _validate_slot(db: Session, venue_id: int, capacity: int, start: datetime, end: datetime,
                   exclude_event_id: int | None = None) -> Venue:
    venue = venue_service.get_venue(db, venue_id)
    if not venue.is_active:
        raise ServiceError("This venue is not active", 409, "conflict")
    if capacity > venue.capacity:
        raise ServiceError(
            f"Event capacity ({capacity}) exceeds venue capacity ({venue.capacity})", 422, "validation"
        )
    conflicts = venue_service.find_conflicts(db, venue_id, start, end, exclude_event_id)
    if conflicts:
        c = conflicts[0]
        raise ServiceError(
            f"Venue is already booked for '{c.title}' during that time. Choose another time or venue.", 409, "conflict"
        )
    return venue


def create_event(db: Session, actor: User, data: EventCreate, source: str = "api") -> Event:
    _require_admin(actor)
    _validate_slot(db, data.venue_id, data.capacity, data.start_time, data.end_time)
    event = Event(**data.model_dump(), created_by=actor.id, status=STATUS_SCHEDULED)
    db.add(event)
    db.flush()
    audit_service.record(db, actor.id, "event.create", "event", event.id, {"title": event.title}, source)
    db.commit()
    return get_event(db, event.id)


def update_event(db: Session, actor: User, event_id: int, data: EventUpdate, source: str = "api") -> Event:
    _require_admin(actor)
    event = get_event(db, event_id, for_update=True)
    if event.status != STATUS_SCHEDULED:
        raise ServiceError(f"A {event.status.lower()} event cannot be updated", 409, "conflict")
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    new = {k: changes.get(k, getattr(event, k)) for k in ("venue_id", "capacity", "start_time", "end_time")}
    if new["end_time"] <= new["start_time"]:
        raise ServiceError("end_time must be after start_time", 422, "validation")
    confirmed = registered_count(db, event.id)
    if new["capacity"] < confirmed:
        raise ServiceError(f"Capacity cannot be lower than the {confirmed} confirmed registrations", 409, "conflict")
    _validate_slot(db, new["venue_id"], new["capacity"], new["start_time"], new["end_time"], exclude_event_id=event.id)
    for k, v in changes.items():
        setattr(event, k, v)
    audit_service.record(
        db, actor.id, "event.update", "event", event.id,
        {k: str(v) for k, v in changes.items()}, source,
    )
    db.commit()
    return get_event(db, event.id)


def cancel_event(db: Session, actor: User, event_id: int, source: str = "api") -> Event:
    _require_admin(actor)
    event = get_event(db, event_id, for_update=True)
    if event.status == STATUS_CANCELLED:
        raise ServiceError("This event is already cancelled", 409, "conflict")
    if event.status == STATUS_COMPLETED:
        raise ServiceError("A completed event cannot be cancelled", 409, "conflict")
    now = now_utc()
    affected = 0
    for reg in db.scalars(select(Registration).where(
            Registration.event_id == event.id, Registration.status == REG_CONFIRMED)):
        reg.status = REG_CANCELLED
        reg.cancelled_at = now
        affected += 1
    event.status = STATUS_CANCELLED
    audit_service.record(
        db, actor.id, "event.cancel", "event", event.id,
        {"title": event.title, "registrations_cancelled": affected}, source,
    )
    db.commit()
    return get_event(db, event.id)


def _tokens(q: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", q.lower()) if t not in STOPWORDS]


def _token_clause(token: str):
    pattern = rf"\m{re.escape(token)}\M" if len(token) <= 3 else rf"\m{re.escape(token)}"
    haystack = func.concat_ws(" ", Event.title, Event.category, Event.description)
    return haystack.op("~*")(pattern)


def list_events(
    db: Session, viewer: User | None = None, q: str | None = None, status: str | None = None,
    category: str | None = None, venue_id: int | None = None, date_from: datetime | None = None,
    date_to: datetime | None = None, upcoming_only: bool = False, limit: int = 50, offset: int = 0,
) -> tuple[list[dict], int]:
    conds = []
    if status:
        conds.append(Event.status == status.upper())
    if category:
        conds.append(func.lower(Event.category) == category.lower())
    if venue_id:
        conds.append(Event.venue_id == venue_id)
    if date_from:
        conds.append(Event.start_time >= date_from)
    if date_to:
        conds.append(Event.start_time < date_to)
    if upcoming_only:
        conds.append(Event.start_time >= now_utc())
        conds.append(Event.status == STATUS_SCHEDULED)

    tokens = _tokens(q) if q else []

    def run(token_conds_mode: str):
        c = list(conds)
        if tokens:
            clauses = [_token_clause(t) for t in tokens]
            c.append(and_(*clauses) if token_conds_mode == "all" else or_(*clauses))
        total = db.scalar(select(func.count()).select_from(Event).where(*c)) or 0
        rows = list(db.scalars(
            select(Event).where(*c).order_by(Event.start_time).limit(limit).offset(offset)
        ))
        return rows, total

    rows, total = run("all")
    if tokens and total == 0 and len(tokens) > 1:
        rows, total = run("any")
    return [to_out(db, e, viewer) for e in rows], total


def categories(db: Session) -> list[str]:
    return [c for c in db.scalars(select(Event.category).distinct().order_by(Event.category))]


__all__ = ["case"]
