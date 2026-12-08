"""register_participant, cancel_registration (current user only)."""
from .base import USER, Tool, ToolContext, ToolError
from .schemas import CancelRegistrationArgs, RegisterArgs
from .services import get_services, to_plain


def _need_user(ctx: ToolContext) -> int:
    if ctx.user_id is None:
        raise ToolError("Please log in first.", "not_logged_in")
    return ctx.user_id


def _register(ctx: ToolContext, a: RegisterArgs):
    return to_plain(get_services().register(_need_user(ctx), a.event_id))


def _cancel(ctx: ToolContext, a: CancelRegistrationArgs):
    return to_plain(get_services().cancel_registration(_need_user(ctx), a.event_id))


TOOLS = [
    Tool("register_participant", "Register the CURRENT user for an event by event id.", RegisterArgs, _register,
         roles=frozenset({USER})),
    Tool("cancel_registration",
         "Cancel the CURRENT user's registration for an event (the user is asked to confirm first).",
         CancelRegistrationArgs, _cancel, roles=frozenset({USER}), destructive=True,
         confirm_text=lambda a: f"cancel your registration for event #{a.event_id}"),
]
