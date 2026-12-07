from datetime import datetime, time, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.errors import ApiError
from app.models import AuditLog, Event, EventStatus, Registration, RegistrationStatus


def _active_count(db: Session, event_id: int) -> int:
    return db.scalar(select(func.count(Registration.id)).where(
        Registration.event_id == event_id,
        Registration.status == RegistrationStatus.REGISTERED,
    )) or 0


def _event_is_past(event: Event) -> bool:
    starts_at = datetime.combine(event.date, event.time or time.min).replace(tzinfo=timezone.utc)
    return starts_at < datetime.now(timezone.utc)


def register(user_id: int, event_id: int, db: Session) -> Registration:
    # Locking the event row serializes registrations for an event on databases that support row locks.
    event = db.scalar(select(Event).where(Event.id == event_id).with_for_update())
    if event is None:
        raise ApiError(404, "NOT_FOUND", "Event not found")
    if event.status != EventStatus.SCHEDULED:
        raise ApiError(409, "EVENT_CANCELLED", "This event is not open for registration")
    if _event_is_past(event):
        raise ApiError(409, "EVENT_CANCELLED", "Registration is closed for past events")
    existing = db.scalar(select(Registration).where(Registration.user_id == user_id, Registration.event_id == event_id))
    if existing and existing.status == RegistrationStatus.REGISTERED:
        raise ApiError(409, "ALREADY_REGISTERED", "You are already registered for this event")
    if _active_count(db, event_id) >= event.capacity:
        raise ApiError(409, "EVENT_FULL", "This event has reached capacity")
    if existing:
        existing.status = RegistrationStatus.REGISTERED
        existing.registered_at = datetime.now(timezone.utc)
        registration = existing
    else:
        registration = Registration(user_id=user_id, event_id=event_id, status=RegistrationStatus.REGISTERED)
        db.add(registration)
    db.flush()
    db.add(AuditLog(user_id=user_id, action="REGISTRATION_CREATED", resource_type="registration",
                    resource_id=str(registration.id), detail={"event_id": event_id}))
    db.commit()
    return db.scalar(select(Registration).options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user)).where(Registration.id == registration.id))


def cancel_registration(user_id: int, event_id: int, db: Session) -> Registration:
    registration = db.scalar(select(Registration).options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user)).where(
        Registration.user_id == user_id,
        Registration.event_id == event_id,
        Registration.status == RegistrationStatus.REGISTERED,
    ))
    if registration is None:
        raise ApiError(404, "NOT_REGISTERED", "No active registration found for this event")
    registration.status = RegistrationStatus.CANCELLED
    db.add(AuditLog(user_id=user_id, action="REGISTRATION_CANCELLED", resource_type="registration",
                    resource_id=str(registration.id), detail={"event_id": event_id}))
    db.commit()
    return registration


def get_registration_status(user_id: int, event_id: int, db: Session) -> RegistrationStatus | None:
    return db.scalar(select(Registration.status).where(Registration.user_id == user_id, Registration.event_id == event_id))


def list_user_registrations(user_id: int, db: Session) -> list[Registration]:
    return list(db.scalars(select(Registration).options(joinedload(Registration.event).joinedload(Event.venue), joinedload(Registration.user)).where(Registration.user_id == user_id).order_by(Registration.registered_at.desc())).unique())


def list_event_registrations(event_id: int, db: Session) -> list[Registration]:
    if db.get(Event, event_id) is None:
        raise ApiError(404, "NOT_FOUND", "Event not found")
    return list(db.scalars(select(Registration).options(joinedload(Registration.user), joinedload(Registration.event).joinedload(Event.venue)).where(Registration.event_id == event_id).order_by(Registration.registered_at.desc())).unique())


def cancel_event_registrations(event_id: int, db: Session, actor_id: int | None = None) -> int:
    """Cancel registrations with the event in the caller's transaction."""
    registrations = db.scalars(select(Registration).where(
        Registration.event_id == event_id,
        Registration.status == RegistrationStatus.REGISTERED,
    )).all()
    for registration in registrations:
        registration.status = RegistrationStatus.CANCELLED
        db.add(AuditLog(user_id=actor_id or registration.user_id, action="EVENT_REGISTRATION_CANCELLED",
                        resource_type="registration", resource_id=str(registration.id),
                        detail={"event_id": event_id}))
    # The event service commits these status changes and audit rows with its event cancellation.
    return len(registrations)
