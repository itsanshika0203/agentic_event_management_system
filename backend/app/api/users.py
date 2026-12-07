from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.dependencies import require_admin
from app.models import Role, User
from app.schemas import Page, RoleUpdate, UserOut

router = APIRouter(prefix="/admin/users", tags=["admin"])


@router.get("", response_model=Page)
def list_users(q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), _: User = Depends(require_admin), db: Session = Depends(get_db)):
    statement = select(User)
    count_statement = select(func.count(User.id))
    if q:
        search = f"%{q.strip()}%"
        predicate = or_(User.name.ilike(search), User.email.ilike(search))
        statement, count_statement = statement.where(predicate), count_statement.where(predicate)
    total = db.scalar(count_statement) or 0
    users = db.scalars(statement.order_by(User.id).offset((page - 1) * page_size).limit(page_size)).all()
    return Page(items=users, total=total, page=page, page_size=page_size)


@router.patch("/{user_id}/role", response_model=UserOut)
def update_role(user_id: int, data: RoleUpdate, actor: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise ApiError(404, "NOT_FOUND", "User not found")
    if target.id == actor.id and data.role != Role.ADMIN:
        raise ApiError(409, "VALIDATION_ERROR", "You cannot remove your own admin role")
    target.role = data.role
    db.commit()
    db.refresh(target)
    return target
