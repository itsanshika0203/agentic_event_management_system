from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from app.agent.context import AgentContext
from app.core.timeutil import parse_datetime
from app.services import event_service, venue_service
from app.tools._common import remember_events, safe


class AvailabilityInput(BaseModel):
    event_id: int | None = Field(None, description="Check seat availability and venue status of this event")
    venue_id: int | None = Field(None, description="Venue id to check for a time window")
    venue_name: str | None = Field(None, description="Venue name if the id is unknown")
    start_time: str | None = Field(None, description="ISO datetime, required with venue")
    end_time: str | None = Field(None, description="ISO datetime, required with venue")


def build_venue_tools(ctx: AgentContext) -> list[StructuredTool]:
    db = ctx.db

    @safe
    def check_venue_availability(event_id=None, venue_id=None, venue_name=None, start_time=None, end_time=None) -> dict:
        if event_id:
            event = event_service.get_event(db, event_id)
            out = event_service.to_out(db, event, ctx.user)
            remember_events(ctx, [event.id])
            return {
                "ok": True, "mode": "event", "event_id": event.id, "title": event.title, "status": event.status,
                "venue": event.venue.name, "venue_active": event.venue.is_active,
                "capacity": event.capacity, "registered": out["registered_count"], "spots_left": out["spots_left"],
                "already_registered": out["is_registered"],
                "available": event.status == "SCHEDULED" and out["spots_left"] > 0 and not out["is_registered"],
            }
        if venue_id is None and venue_name:
            venue = venue_service.find_by_name(db, venue_name)
            if not venue:
                return {"ok": False, "error": f"No venue matches '{venue_name}'", "code": "not_found"}
            venue_id = venue.id
        if venue_id is None or not start_time or not end_time:
            return {"ok": False, "error": "Provide an event_id, or a venue plus start_time and end_time", "code": "validation"}
        result = venue_service.check_availability(db, venue_id, parse_datetime(start_time), parse_datetime(end_time))
        return {"ok": True, "mode": "venue", **result}

    return [StructuredTool.from_function(
        check_venue_availability, name="check_venue_availability", args_schema=AvailabilityInput,
        description=("Check availability. With event_id: seats left and registration possibility for that event. "
                     "With venue + start_time + end_time: whether the venue is free (no conflicting event)."),
    )]
