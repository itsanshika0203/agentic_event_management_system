from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models import User
from app.models.user import ROLE_ADMIN, ROLE_USER
from app.schemas.user import AdminUserUpdate, UserCreate, UserUpdate
from app.services import audit_service
from app.services.common import ServiceError, forbidden, not_found


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def register(db: Session, data: UserCreate, role: str = ROLE_USER) -> User:
    if get_by_email(db, data.email):
        raise ServiceError("An account with this email already exists", 409, "duplicate")
    user = User(name=data.name.strip(), email=data.email.lower(), password_hash=hash_password(data.password), role=role)
    db.add(user)
    db.flush()
    audit_service.record(db, user.id, "user.register", "user", user.id)
    db.commit()
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    user = get_by_email(db, email)
    if not user or not verify_password(password, user.password_hash):
        raise ServiceError("Invalid email or password", 401, "invalid_credentials")
    if not user.is_active:
        raise ServiceError("This account has been deactivated", 403, "inactive")
    return user


def update_profile(db: Session, user: User, data: UserUpdate) -> User:
    if data.name:
        user.name = data.name.strip()
    if data.password:
        user.password_hash = hash_password(data.password)
    audit_service.record(db, user.id, "user.update_profile", "user", user.id)
    db.commit()
    return user


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id)))


def admin_update(db: Session, actor: User, user_id: int, data: AdminUserUpdate) -> User:
    if not actor.is_admin:
        raise forbidden()
    user = db.get(User, user_id)
    if not user:
        raise not_found("User")
    if user.id == actor.id and (data.role == ROLE_USER or data.is_active is False):
        raise ServiceError("You cannot demote or deactivate your own account", 400, "self_change")
    if data.role is not None:
        user.role = data.role
    if data.is_active is not None:
        user.is_active = data.is_active
    audit_service.record(db, actor.id, "user.admin_update", "user", user.id, data.model_dump(exclude_none=True))
    db.commit()
    return user


def ensure_user(db: Session, name: str, email: str, password: str, role: str) -> User:
    existing = get_by_email(db, email)
    if existing:
        return existing
    return register(db, UserCreate(name=name, email=email, password=password), role=role)


__all__ = ["ROLE_ADMIN"]
