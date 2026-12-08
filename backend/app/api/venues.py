from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.dependencies import get_current_user, require_admin
from app.models import Event, EventStatus, Venue
from app.schemas import EventOut, VenueOut

router = APIRouter(prefix="/venues", tags=["venues"])
PageNumber = Annotated[int, Query(ge=1)]
PageSize = Annotated[int, Query(ge=1, le=100)]


class VenueInput(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    capacity: int = Field(gt=0)
    location: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


def get_venue(db: Session, venue_id: int, *, lock: bool = False) -> Venue:
    query = select(Venue).where(Venue.id == venue_id)
    venue = db.scalar(query.with_for_update() if lock else query)
    if venue is None:
        raise ApiError(404, "VENUE_NOT_FOUND", "Venue not found")
    return venue


@router.get("", dependencies=[Depends(get_current_user)])
def list_venues(db: Session = Depends(get_db), q: str = "", page: PageNumber = 1, page_size: PageSize = 20):
    query = select(Venue)
    if q:
        query = query.where(or_(Venue.name.icontains(q, autoescape=True), Venue.location.icontains(q, autoescape=True)))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(query.order_by(Venue.name, Venue.id).offset((page - 1) * page_size).limit(page_size))
    return dict(items=[VenueOut.model_validate(venue) for venue in items], total=total, page=page, page_size=page_size)


@router.get("/{venue_id}", response_model=VenueOut, dependencies=[Depends(get_current_user)])
def venue_details(venue_id: int, db: Session = Depends(get_db)):
    return get_venue(db, venue_id)


@router.post("", response_model=VenueOut, status_code=201, dependencies=[Depends(require_admin)])
def create_venue(payload: VenueInput, db: Session = Depends(get_db)):
    venue = Venue(**payload.model_dump())
    db.add(venue)
    db.commit()
    return venue


@router.put("/{venue_id}", response_model=VenueOut, dependencies=[Depends(require_admin)])
def update_venue(venue_id: int, payload: VenueInput, db: Session = Depends(get_db)):
    venue = get_venue(db, venue_id, lock=True)
    largest_event = db.scalar(select(func.max(Event.capacity)).where(
        Event.venue_id == venue.id, Event.status == EventStatus.SCHEDULED,
    ))
    if largest_event is not None and largest_event > payload.capacity:
        raise ApiError(409, "VENUE_CAPACITY_EXCEEDED", "A scheduled event exceeds the new venue capacity")
    for field, value in payload.model_dump().items():
        setattr(venue, field, value)
    db.commit()
    return venue


@router.get("/{venue_id}/availability", dependencies=[Depends(get_current_user)])
def venue_availability(venue_id: int, start: datetime, end: datetime, db: Session = Depends(get_db)):
    # Event date and time are stored in UTC without an offset.
    if start.tzinfo is not None:
        start = start.astimezone(timezone.utc).replace(tzinfo=None)
    if end.tzinfo is not None:
        end = end.astimezone(timezone.utc).replace(tzinfo=None)
    if start >= end:
        raise ApiError(422, "INVALID_TIME_RANGE", "Start must be before end")
    venue = get_venue(db, venue_id)
    events = db.scalars(select(Event).where(
        Event.venue_id == venue.id, Event.status == EventStatus.SCHEDULED,
        Event.date.between(start.date(), end.date()),
    ).order_by(Event.date, Event.time))
    conflicts = [
        EventOut.model_validate(event) for event in events
        if start <= datetime.combine(event.date, event.time) < end
    ]
    return dict(available=not conflicts, conflicts=conflicts)
