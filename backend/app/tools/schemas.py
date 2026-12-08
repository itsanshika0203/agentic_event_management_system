"""Pydantic argument schemas. extra='forbid' means the model can never smuggle
in a user_id or role: only the JWT supplies those."""
from datetime import date as Date, datetime, time as Time
from pydantic import BaseModel, ConfigDict, Field, model_validator


class _Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchEventsArgs(_Args):
    keyword: str | None = Field(None, max_length=100, description="Words in title/description, e.g. 'AI workshop'")
    date_from: Date | None = Field(None, description="YYYY-MM-DD, inclusive")
    date_to: Date | None = Field(None, description="YYYY-MM-DD, inclusive")
    venue_id: int | None = Field(None, gt=0)
    status: str | None = Field(None, max_length=20, description="e.g. scheduled, cancelled")


class GetEventArgs(_Args):
    event_id: int = Field(gt=0)


class CheckVenueArgs(_Args):
    venue_id: int = Field(gt=0)
    start: datetime = Field(description="ISO 8601 start, e.g. 2026-12-12T10:00:00")
    end: datetime = Field(description="ISO 8601 end")

    @model_validator(mode="after")
    def _order(self):
        if self.end <= self.start:
            raise ValueError("end must be after start")
        return self


class RegisterArgs(_Args):
    event_id: int = Field(gt=0)


class CancelRegistrationArgs(_Args):
    event_id: int = Field(gt=0)


class CreateEventArgs(_Args):
    title: str = Field(min_length=3, max_length=150)
    description: str = Field("", max_length=2000)
    date: Date
    time: Time
    duration_minutes: int = Field(60, ge=1, le=1440)
    venue_id: int = Field(gt=0)
    capacity: int = Field(gt=0, le=100000)


class UpdateEventArgs(_Args):
    event_id: int = Field(gt=0)
    title: str | None = Field(None, min_length=3, max_length=150)
    description: str | None = Field(None, max_length=2000)
    date: Date | None = None
    time: Time | None = None
    duration_minutes: int | None = Field(None, ge=1, le=1440)
    venue_id: int | None = Field(None, gt=0)
    capacity: int | None = Field(None, gt=0, le=100000)

    @model_validator(mode="after")
    def _something(self):
        if not self.model_dump(exclude={"event_id"}, exclude_none=True):
            raise ValueError("provide at least one field to update")
        return self


class CancelEventArgs(_Args):
    event_id: int = Field(gt=0)


class PolicyArgs(_Args):
    query: str = Field(min_length=3, max_length=300)
    top_k: int = Field(4, ge=1, le=10)
