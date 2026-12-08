"""check_venue_availability."""
from .base import Tool, ToolContext
from .schemas import CheckVenueArgs
from .services import get_services, to_plain


def _check(ctx: ToolContext, a: CheckVenueArgs):
    return to_plain(get_services().check_venue_availability(a.venue_id, a.start, a.end))


TOOLS = [Tool("check_venue_availability",
              "Check whether a venue is free for a time slot. Returns available yes/no and conflicting events.",
              CheckVenueArgs, _check)]
