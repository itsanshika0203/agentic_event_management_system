from datetime import date, datetime, time
import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_serializer
from typing import Annotated, Literal

from app.models import RegistrationStatus, Role


class UserCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    email: EmailStr
    password: Annotated[str, StringConstraints(min_length=8, max_length=128, pattern=re.compile(r"^(?=.*[A-Za-z])(?=.*\d).+$"))]


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: EmailStr
    role: Role
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class RoleUpdate(BaseModel):
    role: Role


class VenueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    capacity: int
    location: str


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str
    date: date
    time: time
    duration_minutes: int = 60
    venue_id: int
    venue: VenueOut
    capacity: int
    registered_count: int = 0
    spots_left: int = 0
    status: str
    created_by: int
    poster_url: str | None = None
    my_registration_status: RegistrationStatus | None = None

    @field_serializer("time")
    def serialize_time(self, value: time) -> str:
        return value.isoformat(timespec="minutes")


class RegistrationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    event_id: int
    registered_at: datetime
    status: RegistrationStatus
    event: EventOut | None = None
    user: UserOut | None = None


class Page(BaseModel):
    items: list[UserOut]
    total: int
    page: int
    page_size: int

class ToolCallOut(BaseModel):
    tool: str
    input: dict[str, object]
    output: dict[str, object] | str
    status: Literal["ok", "error", "pending"]
    latency_ms: float
    started_at: datetime


class AgentRunSummary(BaseModel):
    run_id: str
    session_id: str
    user_id: int
    user_name: str
    request: str
    intent: str | None
    status: str
    tool_count: int
    latency_ms: float
    created_at: datetime


class AgentRunDetail(AgentRunSummary):
    final_response: str | None
    error: str | None
    tool_calls: list[ToolCallOut]


class PageAgentRuns(BaseModel):
    items: list[AgentRunSummary]
    total: int
    page: int
    page_size: int


class RegistrationByDay(BaseModel):
    date: date
    count: int


class RecentActivity(BaseModel):
    type: str
    text: str
    at: datetime


class VenueHealth(BaseModel):
    venue_id: int
    venue_name: str
    utilization_pct: float
    booked_events: int


class AgentSummary(BaseModel):
    runs_today: int
    error_rate_pct: float
    avg_latency_ms: float


class DashboardStats(BaseModel):
    total_events: int
    upcoming_events: int
    my_registrations: int
    total_registrations: int
    capacity_utilization_pct: float
    registrations_by_day: list[RegistrationByDay]
    upcoming: list[EventOut]
    recent_activity: list[RecentActivity]
    venue_health: list[VenueHealth]
    agent_summary: AgentSummary | None
