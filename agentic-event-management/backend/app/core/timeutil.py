from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

APP_TZ = ZoneInfo(settings.app_timezone)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def to_aware_utc(dt: datetime) -> datetime:
    """Naive datetimes are interpreted in the app timezone; everything is stored as UTC."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=APP_TZ)
    return dt.astimezone(timezone.utc)


def parse_datetime(value: str) -> datetime:
    return to_aware_utc(datetime.fromisoformat(value.replace("Z", "+00:00")))


def day_bounds(d: date) -> tuple[datetime, datetime]:
    start = datetime.combine(d, time.min, tzinfo=APP_TZ)
    return start.astimezone(timezone.utc), (start + timedelta(days=1)).astimezone(timezone.utc)


def this_weekend(today: date | None = None) -> tuple[date, date]:
    """Saturday and Sunday of the current week (if today is Sunday, that Sunday only)."""
    today = today or datetime.now(APP_TZ).date()
    wd = today.weekday()  # Mon=0 .. Sun=6
    if wd == 6:
        return today, today
    saturday = today + timedelta(days=5 - wd)
    return saturday, saturday + timedelta(days=1)


def fmt_local(dt: datetime) -> str:
    return dt.astimezone(APP_TZ).strftime("%a %d %b %Y, %I:%M %p")
