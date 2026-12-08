from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from app.agent.context import AgentContext
from app.services import registration_service
from app.tools._common import safe


class RegInput(BaseModel):
    event_id: int = Field(description="Numeric event id")


class Empty(BaseModel):
    pass


def build_registration_tools(ctx: AgentContext) -> list[StructuredTool]:
    db, user = ctx.db, ctx.user

    @safe
    def register_participant(event_id: int) -> dict:
        reg = registration_service.register(db, user, event_id, source="agent")
        return {"ok": True, "message": reg["message"], "confirmation_number": reg["id"],
                "event": reg["event_title"], "status": reg["status"]}

    @safe
    def cancel_registration(event_id: int) -> dict:
        reg = registration_service.cancel(db, user, event_id, source="agent")
        return {"ok": True, "message": f"Your registration for '{reg['event_title']}' was cancelled.",
                "event": reg["event_title"], "status": reg["status"]}

    @safe
    def get_my_registrations() -> dict:
        regs = registration_service.my_registrations(db, user)
        return {"ok": True, "count": len(regs), "registrations": [
            {"event_id": r["event_id"], "event": r["event_title"], "status": r["status"],
             "starts": r["event_start"].isoformat(), "venue": r["venue_name"], "confirmation_number": r["id"]}
            for r in regs
        ]}

    return [
        StructuredTool.from_function(register_participant, name="register_participant", args_schema=RegInput,
            description="Register the CURRENT user for an event. Validates capacity, status and duplicates."),
        StructuredTool.from_function(cancel_registration, name="cancel_registration", args_schema=RegInput,
            description="DESTRUCTIVE. Cancel the CURRENT user's registration for an event. Requires user confirmation."),
        StructuredTool.from_function(get_my_registrations, name="get_my_registrations", args_schema=Empty,
            description="List the current user's registrations and their status."),
    ]
