from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.timeutil import to_aware_utc
from app.db.session import get_db
from app.models import User
from app.schemas.venue import VenueCreate, VenueOut, VenueUpdate
from app.services import venue_service

router = APIRouter(prefix="/api/venues", tags=["venues"])


@router.post("", response_model=VenueOut, status_code=status.HTTP_201_CREATED)
def create_venue(data: VenueCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return venue_service.create_venue(db, user, data)


@router.get("", response_model=list[VenueOut])
def list_venues(include_inactive: bool = False, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return venue_service.list_venues(db, include_inactive and user.is_admin)


@router.get("/{venue_id}/availability")
def availability(
    venue_id: int, start: datetime = Query(...), end: datetime = Query(...), exclude_event_id: int | None = None,
    _: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    return venue_service.check_availability(db, venue_id, to_aware_utc(start), to_aware_utc(end), exclude_event_id)


@router.get("/{venue_id}", response_model=VenueOut)
def get_venue(venue_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return venue_service.get_venue(db, venue_id)


@router.put("/{venue_id}", response_model=VenueOut)
def update_venue(venue_id: int, data: VenueUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return venue_service.update_venue(db, user, venue_id, data)


@router.delete("/{venue_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_venue(venue_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    venue_service.delete_venue(db, user, venue_id)
    return Response(status_code=204)
