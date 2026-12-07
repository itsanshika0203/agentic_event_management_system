from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.dependencies import require_admin
from app.models import AgentRun, ToolCall, User
from app.schemas import AgentRunDetail, AgentRunSummary, PageAgentRuns, ToolCallOut

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/agent-runs", response_model=PageAgentRuns)
def list_agent_runs(
    status: str | None = None, user_id: int | None = None,
    date_from: date | None = None, date_to: date | None = None,
    tool: str | None = None, error: bool | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin), db: Session = Depends(get_db),
):
    if date_from and date_to and date_from > date_to:
        raise ApiError(422, "VALIDATION_ERROR", "date_from must be on or before date_to")
    filters = []
    if status:
        filters.append(AgentRun.status.ilike(status))
    if user_id is not None:
        filters.append(AgentRun.user_id == user_id)
    if date_from:
        filters.append(AgentRun.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        filters.append(AgentRun.created_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc))
    if error is not None:
        filters.append(AgentRun.error.is_not(None) if error else AgentRun.error.is_(None))
    if tool:
        filters.append(AgentRun.run_id.in_(select(ToolCall.run_id).where(ToolCall.tool == tool)))

    base = select(AgentRun).where(*filters)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    runs = db.scalars(base.order_by(AgentRun.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    items = []
    for run in runs:
        user = db.get(User, run.user_id)
        count = db.scalar(select(func.count(ToolCall.id)).where(ToolCall.run_id == run.run_id)) or 0
        items.append(AgentRunSummary(run_id=run.run_id, session_id=run.session_id, user_id=run.user_id,
            user_name=user.name if user else "Deleted user", request=run.request, intent=run.intent,
            status=run.status, tool_count=count, latency_ms=run.latency_ms, created_at=run.created_at))
    return PageAgentRuns(items=items, total=total, page=page, page_size=page_size)


@router.get("/agent-runs/{run_id}", response_model=AgentRunDetail)
def get_agent_run(run_id: str, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    run = db.get(AgentRun, run_id)
    if run is None:
        raise ApiError(404, "NOT_FOUND", "Agent run not found")
    user = db.get(User, run.user_id)
    calls = db.scalars(select(ToolCall).where(ToolCall.run_id == run_id).order_by(ToolCall.started_at)).all()
    return AgentRunDetail(run_id=run.run_id, session_id=run.session_id, user_id=run.user_id,
        user_name=user.name if user else "Deleted user", request=run.request, intent=run.intent,
        status=run.status, tool_count=len(calls), latency_ms=run.latency_ms, created_at=run.created_at,
        final_response=run.final_response, error=run.error,
        tool_calls=[ToolCallOut(tool=call.tool, input=call.input, output=call.output,
            status=call.status, latency_ms=call.latency_ms, started_at=call.started_at) for call in calls])
