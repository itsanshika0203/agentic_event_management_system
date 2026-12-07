from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models import User
from app.schemas import RegistrationOut
from app.services import registration_service

router = APIRouter(tags=["registrations"])


@router.post("/events/{event_id}/register", response_model=RegistrationOut, status_code=201)
def register_for_event(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.register(user.id, event_id, db)


@router.delete("/events/{event_id}/register", response_model=RegistrationOut)
def cancel_own_registration(event_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.cancel_registration(user.id, event_id, db)


@router.get("/events/{event_id}/registrations", response_model=list[RegistrationOut])
def registrations_for_event(event_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return registration_service.list_event_registrations(event_id, db)


@router.get("/registrations/me", response_model=list[RegistrationOut])
def my_registrations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.list_user_registrations(user.id, db)
