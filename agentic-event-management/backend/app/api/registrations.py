from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.registration import RegistrationOut
from app.services import registration_service

router = APIRouter(prefix="/api/registrations", tags=["registrations"])


@router.get("/me", response_model=list[RegistrationOut])
def my_registrations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return registration_service.my_registrations(db, user)


@router.get("", response_model=list[RegistrationOut])
def all_registrations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admin overview of the most recent registrations across all events."""
    return registration_service.all_registrations(db, user)
