from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from app.agent.context import AgentContext
from app.rag import retriever
from app.tools._common import safe


class PolicyInput(BaseModel):
    query: str = Field(description="The policy / FAQ question in natural language")


def build_rag_tools(ctx: AgentContext) -> list[StructuredTool]:
    @safe
    def search_event_policy(query: str) -> dict:
        passages = retriever.search(ctx.db, query, k=4)
        return {
            "ok": True, "count": len(passages), "passages": passages,
            "note": "Answer ONLY from these passages. If empty, say the policy documents do not cover it.",
        }

    return [StructuredTool.from_function(
        search_event_policy, name="search_event_policy", args_schema=PolicyInput,
        description=("Semantic search over the official policy documents (event, registration, cancellation, venue, "
                     "attendance, FAQ). Use for ANY policy, rules, refund, attendance or how-it-works question."),
    )]
