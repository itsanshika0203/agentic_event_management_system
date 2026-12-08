"""The nine tools, in one place."""
from . import event_tools, policy_tools, registration_tools, venue_tools
from .base import Tool, ToolContext


class ToolRegistry:
    def __init__(self, tools: list[Tool]):
        self._tools = {t.name: t for t in tools}

    def get(self, name: str) -> Tool | None:
        return self._tools.get(name)

    def names(self) -> list[str]:
        return list(self._tools)

    def schemas_for(self, role: str | None) -> list[dict]:
        """Only tools this role may use are shown to the LLM (defence in
        depth: run_tool re-checks the role anyway)."""
        ctx = ToolContext(None, role)
        return [t.openai_schema() for t in self._tools.values() if t.allowed(ctx)]


def default_registry() -> ToolRegistry:
    return ToolRegistry([*event_tools.TOOLS, *registration_tools.TOOLS,
                         *venue_tools.TOOLS, *policy_tools.TOOLS])
