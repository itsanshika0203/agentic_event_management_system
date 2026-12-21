"""LangGraph state. Fields from the guide plus a few bookkeeping fields."""
from typing import Any, TypedDict


class AgentState(TypedDict, total=False):
    # --- guide fields ---
    user_id: int | None
    message: str
    intent: str
    tool_calls: list[dict[str, Any]]        # executed calls (name, args)
    tool_results: list[dict[str, Any]]      # their results
    retrieved_documents: list[dict[str, Any]]  # RAG chunks {text, source}
    final_response: str
    # --- bookkeeping ---
    role: str | None                        # from the JWT, never from text
    run_id: str
    session_id: str
    messages: list[dict[str, Any]]          # LLM conversation
    requested_calls: list[dict[str, Any]]   # calls the LLM wants next
    steps: list[dict[str, Any]]             # shown in the UI
    iterations: int
    context: dict[str, Any]                 # session memory (recent events)
    pending_action: dict[str, Any] | None   # waiting for yes/no
    awaiting_confirmation: bool
    handled: bool
    timings: dict[str, int]                 # per-stage latency: llm_ms, llm_calls, tools_ms
    errors: list[str]
