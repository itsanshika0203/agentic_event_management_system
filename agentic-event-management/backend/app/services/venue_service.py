from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Event, Venue
from app.models.event import STATUS_CANCELLED, STATUS_SCHEDULED
from app.models.user import User
from app.schemas.venue import VenueCreate, VenueUpdate
from app.services import audit_service
from app.services.common import ServiceError, forbidden, not_found


def _require_admin(actor: User) -> None:
    if not actor.is_admin:
        raise forbidden("Only administrators can manage venues")


def get_venue(db: Session, venue_id: int) -> Venue:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise not_found("Venue")
    return venue


def find_by_name(db: Session, name: str) -> Venue | None:
    return db.scalar(select(Venue).where(Venue.name.ilike(f"%{name.strip()}%")).order_by(Venue.id))


def list_venues(db: Session, include_inactive: bool = False) -> list[Venue]:
    stmt = select(Venue).order_by(Venue.name)
    if not include_inactive:
        stmt = stmt.where(Venue.is_active.is_(True))
    return list(db.scalars(stmt))


def create_venue(db: Session, actor: User, data: VenueCreate, source: str = "api") -> Venue:
    _require_admin(actor)
    if db.scalar(select(Venue).where(func.lower(Venue.name) == data.name.lower())):
        raise ServiceError("A venue with this name already exists", 409, "duplicate")
    venue = Venue(**data.model_dump())
    db.add(venue)
    db.flush()
    audit_service.record(db, actor.id, "venue.create", "venue", venue.id, {"name": venue.name}, source)
    db.commit()
    return venue


def update_venue(db: Session, actor: User, venue_id: int, data: VenueUpdate) -> Venue:
    _require_admin(actor)
    venue = get_venue(db, venue_id)
    changes = data.model_dump(exclude_unset=True)
    if "capacity" in changes:
        max_event_cap = db.scalar(
            select(func.max(Event.capacity)).where(
                Event.venue_id == venue.id, Event.status == STATUS_SCHEDULED
            )
        )
        if max_event_cap and changes["capacity"] < max_event_cap:
            raise ServiceError(
                f"Capacity cannot be lower than {max_event_cap}, the largest scheduled event here", 409, "conflict"
            )
    for k, v in changes.items():
        setattr(venue, k, v)
    audit_service.record(db, actor.id, "venue.update", "venue", venue.id, changes)
    db.commit()
    return venue


def delete_venue(db: Session, actor: User, venue_id: int) -> None:
    _require_admin(actor)
    venue = get_venue(db, venue_id)
    if db.scalar(select(func.count()).select_from(Event).where(Event.venue_id == venue.id)):
        raise ServiceError("This venue has events and cannot be deleted. Deactivate it instead.", 409, "conflict")
    audit_service.record(db, actor.id, "venue.delete", "venue", venue.id, {"name": venue.name})
    db.delete(venue)
    db.commit()


def find_conflicts(db: Session, venue_id: int, start: datetime, end: datetime,
                   exclude_event_id: int | None = None) -> list[Event]:
    """Scheduled events at the venue whose time range overlaps [start, end)."""
    stmt = select(Event).where(
        Event.venue_id == venue_id,
        Event.status == STATUS_SCHEDULED,
        Event.start_time < end,
        Event.end_time > start,
    )
    if exclude_event_id:
        stmt = stmt.where(Event.id != exclude_event_id)
    return list(db.scalars(stmt.order_by(Event.start_time)))


def check_availability(db: Session, venue_id: int, start: datetime, end: datetime,
                       exclude_event_id: int | None = None) -> dict:
    venue = get_venue(db, venue_id)
    if end <= start:
        raise ServiceError("end must be after start", 422, "validation")
    conflicts = find_conflicts(db, venue_id, start, end, exclude_event_id) if venue.is_active else []
    return {
        "venue_id": venue.id,
        "venue_name": venue.name,
        "venue_capacity": venue.capacity,
        "venue_active": venue.is_active,
        "available": venue.is_active and not conflicts,
        "conflicts": [
            {"event_id": e.id, "title": e.title, "start_time": e.start_time.isoformat(), "end_time": e.end_time.isoformat()}
            for e in conflicts
        ],
    }


__all__ = ["STATUS_CANCELLED"]
