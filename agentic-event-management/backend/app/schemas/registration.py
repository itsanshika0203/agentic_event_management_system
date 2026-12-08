from datetime import datetime

from pydantic import BaseModel


class RegistrationOut(BaseModel):
    id: int
    event_id: int
    event_title: str
    event_start: datetime
    event_end: datetime
    event_status: str
    venue_name: str
    user_id: int
    user_name: str
    user_email: str
    status: str
    registered_at: datetime
    cancelled_at: datetime | None = None
    message: str | None = None
