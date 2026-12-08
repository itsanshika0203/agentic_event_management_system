from datetime import date, datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.venues import MAX_EVENT_MINUTES, PageNumber, PageSize, get_venue, overlapping_events
from app.core.database import get_db
from app.core.errors import ApiError
from app.dependencies import get_current_user, require_admin
from app.models import Event, EventStatus, User
from app.schemas import EventOut
from app.services.registration_service import cancel_event_registrations

router = APIRouter(prefix="/events", tags=["events"])


class EventInput(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    description: str = Field(max_length=2000)
    date: date
    time: time
    duration_minutes: int = Field(default=60, ge=1, le=MAX_EVENT_MINUTES)
    venue_id: int = Field(gt=0)
    capacity: int = Field(gt=0)
    poster_url: str | None = Field(default=None, max_length=2_000_000)
    status: EventStatus = EventStatus.SCHEDULED

    @field_validator("time")
    @classmethod
    def require_local_time(cls, value: time) -> time:
        if value.tzinfo is not None:
            raise ValueError("Use a UTC time without an offset")
        return value


def get_event(db: Session, event_id: int, *, lock: bool = False) -> Event:
    query = select(Event).where(Event.id == event_id)
    event = db.scalar(query.with_for_update() if lock else query)
    if event is None:
        raise ApiError(404, "EVENT_NOT_FOUND", "Event not found")
    return event


def event_response(event: Event, user_id: int | None = None) -> EventOut:
    status = next((registration.status for registration in event.registrations if registration.user_id == user_id), None)
    return EventOut.model_validate(event).model_copy(update={"my_registration_status": status})


def search_events(
    db: Session, *, keyword: str = "", date_from: date | None = None,
    date_to: date | None = None, venue_id: int | None = None,
    status: EventStatus | None = None, page: int = 1, page_size: int = 20,
) -> tuple[list[Event], int]:
    query = select(Event)
    if keyword:
        query = query.where(or_(Event.title.icontains(keyword, autoescape=True), Event.description.icontains(keyword, autoescape=True)))
    if date_from is not None:
        query = query.where(Event.date >= date_from)
    if date_to is not None:
        query = query.where(Event.date <= date_to)
    if venue_id is not None:
        query = query.where(Event.venue_id == venue_id)
    if status is not None:
        query = query.where(Event.status == status)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    query = query.options(selectinload(Event.venue), selectinload(Event.registrations))
    query = query.order_by(Event.date, Event.time, Event.id).offset((page - 1) * page_size).limit(page_size)
    return list(db.scalars(query)), total


def validate_event(db: Session, event: Event) -> None:
    venue = get_venue(db, event.venue_id, lock=True)
    if event.capacity > venue.capacity:
        raise ApiError(409, "VENUE_CAPACITY_EXCEEDED", "Event capacity exceeds venue capacity")
    if event.id is not None and event.capacity < event.registered_count:
        raise ApiError(409, "EVENT_CAPACITY_TOO_LOW", "Capacity cannot be lower than existing registrations")
    if event.status != EventStatus.SCHEDULED:
        return
    start = datetime.combine(event.date, event.time)
    end = start + timedelta(minutes=event.duration_minutes)
    if overlapping_events(db, venue.id, start, end, event.id):
        raise ApiError(409, "VENUE_UNAVAILABLE", "This time overlaps another event at the venue")


@router.get("/public", response_model=list[EventOut])
def public_events(limit: Annotated[int, Query(ge=1, le=20)] = 4, db: Session = Depends(get_db)):
    events, _ = search_events(db, date_from=date.today(), status=EventStatus.SCHEDULED, page_size=limit)
    return [event_response(event) for event in events]


@router.get("")
def list_events(
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
    keyword: str = "", date_from: date | None = None, date_to: date | None = None,
    venue_id: int | None = None, status: EventStatus | None = None,
    page: PageNumber = 1, page_size: PageSize = 20,
):
    events, total = search_events(db, keyword=keyword, date_from=date_from, date_to=date_to,
                                  venue_id=venue_id, status=status, page=page, page_size=page_size)
    return dict(items=[event_response(event, user.id) for event in events], total=total, page=page, page_size=page_size)


@router.get("/{event_id}", response_model=EventOut)
def event_details(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return event_response(get_event(db, event_id), user.id)


@router.post("", response_model=EventOut, status_code=201)
def create_event(payload: EventInput, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    event = Event(**payload.model_dump(), created_by=user.id)
    validate_event(db, event)
    db.add(event)
    db.commit()
    return event_response(event, user.id)


@router.put("/{event_id}", response_model=EventOut)
def update_event(event_id: int, payload: EventInput, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    event = get_event(db, event_id, lock=True)
    was_cancelled = event.status == EventStatus.CANCELLED
    with db.no_autoflush:
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(event, field, value)
        validate_event(db, event)
    if not was_cancelled and event.status == EventStatus.CANCELLED:
        cancel_event_registrations(event.id, db, user.id)
    db.commit()
    return event_response(event, user.id)


@router.delete("/{event_id}", response_model=EventOut)
def cancel_event(event_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    event = get_event(db, event_id, lock=True)
    event.status = EventStatus.CANCELLED
    cancel_event_registrations(event.id, db, user.id)
    db.commit()
    return event_response(event, user.id)
