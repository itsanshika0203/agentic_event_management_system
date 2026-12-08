import operator
from typing import Annotated, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages


class AgentState(TypedDict, total=False):
    user_id: int
    message: str
    messages: Annotated[list[AnyMessage], add_messages]
    intent: str
    tool_calls: Annotated[list[dict], operator.add]
    tool_results: Annotated[list[dict], operator.add]
    retrieved_documents: Annotated[list[dict], operator.add]
    steps: int
    final_response: str
