from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models import User
from app.schemas.chat import ChatRequest, ChatResponse, SessionDetail, SessionSummary
from app.services import chat_service

router = APIRouter(prefix="/api", tags=["ai"])


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat_service.handle_message(db, user, req.message, req.session_id)


@router.get("/chat/sessions", response_model=list[SessionSummary])
def sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat_service.list_sessions(db, user)


@router.get("/chat/sessions/{session_id}", response_model=SessionDetail)
def session_detail(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat_service.get_session(db, user, session_id)


@router.delete("/chat/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    chat_service.delete_session(db, user, session_id)
    return Response(status_code=204)


@router.get("/admin/agent-runs")
def agent_runs(
    status: str | None = Query(None), user_id: int | None = None, limit: int = Query(100, ge=1, le=500),
    _: User = Depends(require_admin), db: Session = Depends(get_db),
):
    return chat_service.list_runs(db, limit, status, user_id)
