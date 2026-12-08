from langchain_core.tools import StructuredTool

from app.agent.context import AgentContext
from app.tools.event_tools import build_event_tools
from app.tools.rag_tools import build_rag_tools
from app.tools.registration_tools import build_registration_tools
from app.tools.venue_tools import build_venue_tools


def build_tools(ctx: AgentContext) -> dict[str, StructuredTool]:
    tools = [
        *build_event_tools(ctx), *build_venue_tools(ctx),
        *build_registration_tools(ctx), *build_rag_tools(ctx),
    ]
    return {t.name: t for t in tools}
