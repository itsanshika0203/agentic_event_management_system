"""Pydantic schemas for POST /api/chat (contract with Member 4)."""
from typing import Any

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = Field(default=None, max_length=36)


class Step(BaseModel):
    tool: str
    input: dict[str, Any] = {}
    status: str  # ok | error | confirmation_required
    summary: str = Field(default="", serialization_alias="output_summary")
    latency_ms: int = 0


class ChatResponse(BaseModel):
    reply: str
    steps: list[Step] = []
    run_id: str
    session_id: str
