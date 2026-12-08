from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.timeutil import day_bounds
from app.db.session import get_db
from app.models import User
from app.schemas.event import EventCreate, EventList, EventOut, EventUpdate
from app.schemas.registration import RegistrationOut
from app.services import event_service, registration_service

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(data: EventCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return event_service.to_out(db, event_service.create_event(db, user, data), user)


@router.get("", response_model=EventList)
def list_events(
    q: str | None = None, status: str | None = Query(None, pattern="^(?i)(SCHEDULED|CANCELLED|COMPLETED)$"),
    category: str | None = None, venue_id: int | None = None, date_from: date | None = None,
    date_to: date | None = None, upcoming_only: bool = False,
    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    start = day_bounds(date_from)[0] if date_from else None
    end = day_bounds(date_to)[1] if date_to else None
    items, total = event_service.list_events(
        db, user, q, status, category, venue_id, start, end, upcoming_only, limit, offset)
    return {"items": items, "total": total}


@router.get("/categories", response_model=list[str])
def categories(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return event_service.categories(db)


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return event_service.to_out(db, event_service.get_event(db, event_id), user)


@router.put("/{event_id}", response_model=EventOut)
def update_event(event_id: int, data: EventUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return event_service.to_out(db, event_service.update_event(db, user, event_id, data), user)


@router.delete("/{event_id}", response_model=EventOut)
def cancel_event(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Cancels the event (soft delete) and releases all registrations."""
    return event_service.to_out(db, event_service.cancel_event(db, user, event_id), user)


@router.post("/{event_id}/register", response_model=RegistrationOut, status_code=status.HTTP_201_CREATED)
def register(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.register(db, user, event_id)


@router.delete("/{event_id}/register", response_model=RegistrationOut)
def cancel_registration(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.cancel(db, user, event_id)


@router.get("/{event_id}/registrations", response_model=list[RegistrationOut])
def event_registrations(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.event_registrations(db, user, event_id)
