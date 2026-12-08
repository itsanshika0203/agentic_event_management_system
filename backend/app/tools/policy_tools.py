"""search_event_policy (RAG). Returns text chunks with their source document."""
from .base import Tool, ToolContext
from .schemas import PolicyArgs
from .services import get_services, to_plain


def _policy(ctx: ToolContext, a: PolicyArgs):
    chunks = to_plain(get_services().search_event_policy(a.query, a.top_k))
    return {"chunks": chunks, "found": bool(chunks)}


TOOLS = [Tool("search_event_policy",
              "Answer policy / FAQ questions (cancellation, refunds, rules) from the indexed documents.",
              PolicyArgs, _policy)]
