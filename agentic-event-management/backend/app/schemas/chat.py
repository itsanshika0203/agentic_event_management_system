from datetime import datetime

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None


class ToolTrace(BaseModel):
    name: str
    input: dict
    status: str
    summary: str
    latency_ms: int | None = None


class ChatResponse(BaseModel):
    session_id: str
    run_id: str
    response: str
    intent: str | None = None
    tool_calls: list[ToolTrace] = []
    needs_confirmation: bool = False
    latency_ms: int | None = None
    provider: str


class SessionSummary(BaseModel):
    id: str
    title: str
    updated_at: datetime


class SessionDetail(SessionSummary):
    messages: list[dict]
