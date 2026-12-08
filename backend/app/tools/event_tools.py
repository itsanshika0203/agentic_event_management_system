"""search_events, get_event_details, create_event, update_event, cancel_event."""
from .base import ADMIN, Tool, ToolContext
from .schemas import (CancelEventArgs, CreateEventArgs, GetEventArgs,
                      SearchEventsArgs, UpdateEventArgs)
from .services import get_services, to_plain

MAX_RESULTS = 10


def _search(ctx: ToolContext, a: SearchEventsArgs):
    events = to_plain(get_services().search_events(
        keyword=a.keyword, date_from=a.date_from, date_to=a.date_to, venue_id=a.venue_id, status=a.status))
    return {"count": len(events), "events": events[:MAX_RESULTS], "truncated": len(events) > MAX_RESULTS}


def _details(ctx: ToolContext, a: GetEventArgs):
    return to_plain(get_services().get_event(a.event_id))


def _create(ctx: ToolContext, a: CreateEventArgs):
    return to_plain(get_services().create_event(ctx.as_user(), a.model_dump(mode="json")))


def _update(ctx: ToolContext, a: UpdateEventArgs):
    data = a.model_dump(mode="json", exclude={"event_id"}, exclude_none=True)
    return to_plain(get_services().update_event(ctx.as_user(), a.event_id, data))


def _cancel(ctx: ToolContext, a: CancelEventArgs):
    return to_plain(get_services().cancel_event(ctx.as_user(), a.event_id))


TOOLS = [
    Tool("search_events",
         "Find events by keyword, date range, venue and/or status. Use first when the user describes an event.",
         SearchEventsArgs, _search),
    Tool("get_event_details", "Get full details of one event by id.", GetEventArgs, _details),
    Tool("create_event", "ADMIN only. Create a new event.", CreateEventArgs, _create, roles=frozenset({ADMIN})),
    Tool("update_event", "ADMIN only. Update fields of an existing event.", UpdateEventArgs, _update,
         roles=frozenset({ADMIN})),
    Tool("cancel_event", "ADMIN only. Cancel an event (the user is asked to confirm first).", CancelEventArgs,
         _cancel, roles=frozenset({ADMIN}), destructive=True,
         confirm_text=lambda a: f"cancel event #{a.event_id}"),
]
