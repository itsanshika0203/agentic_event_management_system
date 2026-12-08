from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class VenueCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    location: str = Field(min_length=2, max_length=255)
    capacity: int = Field(gt=0, le=200000)
    description: str | None = None


class VenueUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    location: str | None = Field(default=None, min_length=2, max_length=255)
    capacity: int | None = Field(default=None, gt=0, le=200000)
    description: str | None = None
    is_active: bool | None = None


class VenueOut(ORMModel):
    id: int
    name: str
    location: str
    capacity: int
    description: str | None = None
    is_active: bool
    created_at: datetime
