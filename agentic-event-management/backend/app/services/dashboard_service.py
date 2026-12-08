from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.timeutil import APP_TZ, now_utc
from app.models import AgentRun, AuditLog, Event, Registration, ToolCall, User, Venue
from app.models.event import STATUS_SCHEDULED
from app.models.registration import REG_CONFIRMED


def stats(db: Session, viewer: User) -> dict:
    now = now_utc()
    total_events = db.scalar(select(func.count()).select_from(Event)) or 0
    upcoming = db.scalar(select(func.count()).select_from(Event).where(
        Event.status == STATUS_SCHEDULED, Event.start_time >= now)) or 0
    total_regs = db.scalar(select(func.count()).select_from(Registration).where(
        Registration.status == REG_CONFIRMED)) or 0
    venues = db.scalar(select(func.count()).select_from(Venue).where(Venue.is_active.is_(True))) or 0

    by_status = {s: n for s, n in db.execute(select(Event.status, func.count()).group_by(Event.status))}
    by_category = [
        {"category": c, "events": n}
        for c, n in db.execute(select(Event.category, func.count()).group_by(Event.category).order_by(func.count().desc()))
    ]
    top = db.execute(
        select(Event.id, Event.title, Event.capacity, func.count(Registration.id))
        .outerjoin(Registration, (Registration.event_id == Event.id) & (Registration.status == REG_CONFIRMED))
        .where(Event.status == STATUS_SCHEDULED)
        .group_by(Event.id).order_by(func.count(Registration.id).desc(), Event.start_time).limit(6)
    ).all()
    fill = [{"event": t, "registered": n, "capacity": cap} for _id, t, cap, n in top]

    since = now - timedelta(days=13)
    day = func.date(func.timezone(str(APP_TZ), Registration.registered_at))
    per_day = {str(d): n for d, n in db.execute(
        select(day, func.count()).where(Registration.registered_at >= since, Registration.status == REG_CONFIRMED)
        .group_by(day))}
    today = now.astimezone(APP_TZ).date()
    trend = []
    for i in range(13, -1, -1):
        d = today - timedelta(days=i)
        trend.append({"date": d.strftime("%d %b"), "registrations": per_day.get(str(d), 0)})

    recent_q = select(AuditLog, User.name).outerjoin(User, User.id == AuditLog.user_id).order_by(AuditLog.id.desc()).limit(10)
    if not viewer.is_admin:
        recent_q = recent_q.where(AuditLog.user_id == viewer.id)
    recent = [
        {"id": a.id, "action": a.action, "entity_type": a.entity_type, "entity_id": a.entity_id,
         "user": name or "System", "source": a.source, "details": a.details, "created_at": a.created_at}
        for a, name in db.execute(recent_q)
    ]

    out = {
        "total_events": total_events, "upcoming_events": upcoming, "total_registrations": total_regs,
        "available_venues": venues, "events_by_status": by_status, "events_by_category": by_category,
        "event_fill": fill, "registration_trend": trend, "recent_activities": recent,
    }
    if viewer.is_admin:
        runs = db.scalar(select(func.count()).select_from(AgentRun)) or 0
        errs = db.scalar(select(func.count()).select_from(AgentRun).where(AgentRun.status == "ERROR")) or 0
        avg = db.scalar(select(func.avg(AgentRun.latency_ms)).where(AgentRun.latency_ms.is_not(None)))
        tool_rows = db.execute(select(ToolCall.name, func.count()).group_by(ToolCall.name).order_by(func.count().desc())).all()
        out["agent"] = {
            "runs": runs, "errors": errs, "avg_latency_ms": int(avg or 0),
            "tool_usage": [{"tool": n, "calls": c} for n, c in tool_rows],
        }
    return out
