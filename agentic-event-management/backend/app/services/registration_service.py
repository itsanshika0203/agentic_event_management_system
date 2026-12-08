from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.timeutil import now_utc
from app.models import Event, Registration, User
from app.models.event import STATUS_SCHEDULED
from app.models.registration import REG_CANCELLED, REG_CONFIRMED
from app.services import audit_service, event_service
from app.services.common import ServiceError, forbidden, not_found


def to_out(reg: Registration, message: str | None = None) -> dict:
    return {
        "id": reg.id, "event_id": reg.event_id, "event_title": reg.event.title,
        "event_start": reg.event.start_time, "event_end": reg.event.end_time,
        "event_status": reg.event.status, "venue_name": reg.event.venue.name,
        "user_id": reg.user_id, "user_name": reg.user.name, "user_email": reg.user.email,
        "status": reg.status, "registered_at": reg.registered_at, "cancelled_at": reg.cancelled_at,
        "message": message,
    }


def _load(db: Session, reg_id: int) -> Registration:
    return db.scalar(
        select(Registration).where(Registration.id == reg_id).options(
            joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user)
        )
    )


def register(db: Session, user: User, event_id: int, source: str = "api") -> dict:
    # Row lock on the event serialises concurrent registrations so capacity can never be oversold.
    event = event_service.get_event(db, event_id, for_update=True)
    if event.status != STATUS_SCHEDULED:
        raise ServiceError(f"Registration is closed: this event is {event.status.lower()}", 409, "conflict")
    if event.start_time <= now_utc():
        raise ServiceError("This event has already started or finished", 409, "conflict")

    reg = db.scalar(select(Registration).where(Registration.user_id == user.id, Registration.event_id == event.id))
    if reg and reg.status == REG_CONFIRMED:
        raise ServiceError("You are already registered for this event", 409, "duplicate")

    if event_service.registered_count(db, event.id) >= event.capacity:
        raise ServiceError("This event is full", 409, "capacity_full")

    if reg:  # previously cancelled: reactivate the same row (keeps the unique constraint intact)
        reg.status, reg.cancelled_at, reg.registered_at = REG_CONFIRMED, None, now_utc()
    else:
        reg = Registration(user_id=user.id, event_id=event.id, status=REG_CONFIRMED)
        db.add(reg)
    db.flush()
    audit_service.record(db, user.id, "registration.create", "registration", reg.id, {"event_id": event.id}, source)
    db.commit()
    return to_out(_load(db, reg.id), message=f"You are registered for '{event.title}'. Confirmation #{reg.id}.")


def cancel(db: Session, user: User, event_id: int, source: str = "api") -> dict:
    event_service.get_event(db, event_id, for_update=True)
    reg = db.scalar(select(Registration).where(Registration.user_id == user.id, Registration.event_id == event_id))
    if not reg or reg.status != REG_CONFIRMED:
        raise ServiceError("You do not have an active registration for this event", 404, "not_found")
    reg.status, reg.cancelled_at = REG_CANCELLED, now_utc()
    audit_service.record(db, user.id, "registration.cancel", "registration", reg.id, {"event_id": event_id}, source)
    db.commit()
    return to_out(_load(db, reg.id), message="Your registration has been cancelled.")


def my_registrations(db: Session, user: User, include_cancelled: bool = True) -> list[dict]:
    stmt = (
        select(Registration).where(Registration.user_id == user.id)
        .options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user))
        .join(Event).order_by(Event.start_time)
    )
    if not include_cancelled:
        stmt = stmt.where(Registration.status == REG_CONFIRMED)
    return [to_out(r) for r in db.scalars(stmt).unique()]


def event_registrations(db: Session, actor: User, event_id: int) -> list[dict]:
    if not actor.is_admin:
        raise forbidden("Only administrators can view an event's participants")
    event_service.get_event(db, event_id)
    stmt = (
        select(Registration).where(Registration.event_id == event_id)
        .options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user))
        .order_by(Registration.registered_at)
    )
    return [to_out(r) for r in db.scalars(stmt).unique()]


def all_registrations(db: Session, actor: User, limit: int = 200) -> list[dict]:
    if not actor.is_admin:
        raise forbidden()
    stmt = (
        select(Registration)
        .options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user))
        .order_by(Registration.registered_at.desc()).limit(limit)
    )
    return [to_out(r) for r in db.scalars(stmt).unique()]


def status_for(db: Session, user: User, event_id: int) -> str:
    reg = db.scalar(select(Registration).where(Registration.user_id == user.id, Registration.event_id == event_id))
    return reg.status if reg else "NOT_REGISTERED"
