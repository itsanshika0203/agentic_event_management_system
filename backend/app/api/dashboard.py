from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user
from app.models import AgentRun, AuditLog, Event, EventStatus, Registration, RegistrationStatus, User, Venue
from app.schemas import AgentSummary, DashboardStats, EventOut, RecentActivity, RegistrationByDay, VenueHealth

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
def dashboard_stats(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = datetime.now(timezone.utc).date()
    all_events = db.scalars(select(Event)).all()
    scheduled = [event for event in all_events if event.status == EventStatus.SCHEDULED and event.date >= today]
    active_registrations = db.scalar(select(func.count(Registration.id)).where(Registration.status == RegistrationStatus.REGISTERED)) or 0
    own_registrations = db.scalar(select(func.count(Registration.id)).where(Registration.user_id == user.id, Registration.status == RegistrationStatus.REGISTERED)) or 0
    total_capacity = sum(event.capacity for event in all_events)
    capacity_pct = round(active_registrations * 100 / total_capacity, 1) if total_capacity else 0.0

    week_start = today - timedelta(days=6)
    day_rows = db.execute(select(func.date(Registration.registered_at), func.count(Registration.id)).where(
        Registration.registered_at >= datetime.combine(week_start, time.min, tzinfo=timezone.utc),
        Registration.status == RegistrationStatus.REGISTERED,
    ).group_by(func.date(Registration.registered_at))).all()
    day_counts = {str(day): count for day, count in day_rows}
    registration_days = [RegistrationByDay(date=week_start + timedelta(days=i), count=day_counts.get(str(week_start + timedelta(days=i)), 0)) for i in range(7)]

    upcoming = sorted(scheduled, key=lambda event: (event.date, event.time))[:5]
    recent = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(5)).all()
    recent_activity = [RecentActivity(type=entry.action, text=f"{entry.action.replace('_', ' ').title()} · {entry.resource_type} {entry.resource_id or ''}".strip(), at=entry.created_at) for entry in recent]

    venue_rows = db.scalars(select(Venue).order_by(Venue.id)).all()
    health = []
    for venue in venue_rows:
        events = [event for event in all_events if event.venue_id == venue.id and event.status == EventStatus.SCHEDULED]
        registered = sum(event.registered_count for event in events)
        health.append(VenueHealth(venue_id=venue.id, venue_name=venue.name, utilization_pct=round(registered * 100 / venue.capacity, 1) if venue.capacity else 0.0, booked_events=len(events)))

    since = datetime.combine(today, time.min, tzinfo=timezone.utc)
    today_runs = db.scalars(select(AgentRun).where(AgentRun.created_at >= since)).all()
    agent_summary = None
    if today_runs:
        errors = sum(bool(run.error) or run.status.lower() == "error" for run in today_runs)
        agent_summary = AgentSummary(runs_today=len(today_runs), error_rate_pct=round(errors * 100 / len(today_runs), 1), avg_latency_ms=round(sum(run.latency_ms for run in today_runs) / len(today_runs), 1))

    return DashboardStats(
        total_events=len(all_events), upcoming_events=len(scheduled), my_registrations=own_registrations,
        total_registrations=active_registrations, capacity_utilization_pct=capacity_pct,
        registrations_by_day=registration_days, upcoming=[EventOut.model_validate(event) for event in upcoming],
        recent_activity=recent_activity, venue_health=health, agent_summary=agent_summary,
    )
