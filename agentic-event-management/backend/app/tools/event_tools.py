from datetime import date, timedelta

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from app.agent.context import AgentContext
from app.core.timeutil import day_bounds, parse_datetime
from app.schemas.event import EventCreate, EventUpdate
from app.services import event_service, venue_service
from app.tools._common import compact_event, remember_events, safe


class SearchEventsInput(BaseModel):
    query: str | None = Field(None, description="Topic keywords, e.g. 'AI workshop'. Omit to list all.")
    date_from: str | None = Field(None, description="Start date YYYY-MM-DD (inclusive)")
    date_to: str | None = Field(None, description="End date YYYY-MM-DD (inclusive)")
    category: str | None = Field(None, description="Exact category, e.g. 'Workshop'")
    only_with_seats: bool = Field(False, description="Only events that still have free seats")


class EventIdInput(BaseModel):
    event_id: int = Field(description="Numeric event id")


class CreateEventInput(BaseModel):
    title: str
    description: str = ""
    category: str = "General"
    start_time: str = Field(description="ISO 8601 datetime, e.g. 2026-12-05T10:00:00")
    end_time: str = Field(description="ISO 8601 datetime")
    venue_id: int | None = Field(None, description="Venue id (preferred)")
    venue_name: str | None = Field(None, description="Venue name if the id is unknown")
    capacity: int = Field(gt=0)


class UpdateEventInput(BaseModel):
    event_id: int
    title: str | None = None
    description: str | None = None
    category: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    venue_id: int | None = None
    capacity: int | None = Field(None, gt=0)


def build_event_tools(ctx: AgentContext) -> list[StructuredTool]:
    db, user = ctx.db, ctx.user

    @safe
    def search_events(query=None, date_from=None, date_to=None, category=None, only_with_seats=False) -> dict:
        start = day_bounds(date.fromisoformat(date_from))[0] if date_from else None
        end = day_bounds(date.fromisoformat(date_to))[0] + timedelta(days=1) if date_to else None
        items, total = event_service.list_events(
            db, viewer=user, q=query, category=category, date_from=start, date_to=end,
            status="SCHEDULED", upcoming_only=True, limit=8,
        )
        if only_with_seats:
            items = [e for e in items if e["spots_left"] > 0]
        remember_events(ctx, [e["id"] for e in items])
        return {"ok": True, "count": len(items), "events": [compact_event(e) for e in items]}

    @safe
    def get_event_details(event_id: int) -> dict:
        e = event_service.to_out(db, event_service.get_event(db, event_id), user)
        remember_events(ctx, [e["id"]])
        return {"ok": True, "event": compact_event(e) | {"description": e["description"], "is_registered": e["is_registered"]}}

    @safe
    def create_event(title, start_time, end_time, capacity, description="", category="General",
                     venue_id=None, venue_name=None) -> dict:
        if venue_id is None and venue_name:
            venue = venue_service.find_by_name(db, venue_name)
            if not venue:
                return {"ok": False, "error": f"No venue matches '{venue_name}'", "code": "not_found"}
            venue_id = venue.id
        if venue_id is None:
            return {"ok": False, "error": "A venue_id or venue_name is required", "code": "validation"}
        data = EventCreate(title=title, description=description, category=category,
                           start_time=parse_datetime(start_time), end_time=parse_datetime(end_time),
                           venue_id=venue_id, capacity=capacity)
        event = event_service.create_event(db, user, data, source="agent")
        remember_events(ctx, [event.id])
        return {"ok": True, "message": "Event created", "event": compact_event(event_service.to_out(db, event))}

    @safe
    def update_event(event_id, **changes) -> dict:
        for key in ("start_time", "end_time"):
            if changes.get(key):
                changes[key] = parse_datetime(changes[key])
        clean = {k: v for k, v in changes.items() if v is not None}
        event = event_service.update_event(db, user, event_id, EventUpdate(**clean), source="agent")
        return {"ok": True, "message": "Event updated", "event": compact_event(event_service.to_out(db, event))}

    @safe
    def cancel_event(event_id: int) -> dict:
        event = event_service.cancel_event(db, user, event_id, source="agent")
        return {"ok": True, "message": f"Event '{event.title}' was cancelled and its registrations were released",
                "event": compact_event(event_service.to_out(db, event))}

    return [
        StructuredTool.from_function(search_events, name="search_events", args_schema=SearchEventsInput,
            description="Search upcoming scheduled events by topic keywords, date range or category."),
        StructuredTool.from_function(get_event_details, name="get_event_details", args_schema=EventIdInput,
            description="Get full details of one event by id, including seats left and whether the user is registered."),
        StructuredTool.from_function(create_event, name="create_event", args_schema=CreateEventInput,
            description="ADMIN ONLY. Create a new event. Fails on venue time conflicts or capacity above the venue's."),
        StructuredTool.from_function(update_event, name="update_event", args_schema=UpdateEventInput,
            description="ADMIN ONLY. Change title, description, category, time, venue or capacity of a scheduled event."),
        StructuredTool.from_function(cancel_event, name="cancel_event", args_schema=EventIdInput,
            description="ADMIN ONLY, DESTRUCTIVE. Cancel an event and release all its registrations. Requires user confirmation."),
    ]
