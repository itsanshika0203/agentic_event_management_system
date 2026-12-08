from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import normalize_dt


class EventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = ""
    category: str = Field(default="General", max_length=80)
    start_time: datetime
    end_time: datetime
    venue_id: int
    capacity: int = Field(gt=0, le=200000)

    _norm = field_validator("start_time", "end_time")(normalize_dt)

    @model_validator(mode="after")
    def _check_order(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, max_length=80)
    start_time: datetime | None = None
    end_time: datetime | None = None
    venue_id: int | None = None
    capacity: int | None = Field(default=None, gt=0, le=200000)

    _norm = field_validator("start_time", "end_time")(normalize_dt)


class EventOut(BaseModel):
    id: int
    title: str
    description: str
    category: str
    start_time: datetime
    end_time: datetime
    venue_id: int
    venue_name: str
    venue_location: str
    capacity: int
    registered_count: int
    spots_left: int
    status: str
    created_by: int | None
    is_registered: bool | None = None


class EventList(BaseModel):
    items: list[EventOut]
    total: int
