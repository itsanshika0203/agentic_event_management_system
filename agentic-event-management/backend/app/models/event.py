from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

STATUS_SCHEDULED = "SCHEDULED"
STATUS_CANCELLED = "CANCELLED"
STATUS_COMPLETED = "COMPLETED"
EVENT_STATUSES = (STATUS_SCHEDULED, STATUS_CANCELLED, STATUS_COMPLETED)


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("capacity > 0", name="ck_events_capacity_positive"),
        CheckConstraint("end_time > start_time", name="ck_events_time_order"),
        CheckConstraint(
            "status IN ('SCHEDULED','CANCELLED','COMPLETED')", name="ck_events_status"
        ),
        Index("ix_events_start_time", "start_time"),
        Index("ix_events_status", "status"),
        Index("ix_events_venue_time", "venue_id", "start_time", "end_time"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(80), default="General", server_default="General")
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    venue_id: Mapped[int] = mapped_column(ForeignKey("venues.id", ondelete="RESTRICT"))
    capacity: Mapped[int]
    status: Mapped[str] = mapped_column(String(12), default=STATUS_SCHEDULED, server_default=STATUS_SCHEDULED)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    venue = relationship("Venue", back_populates="events")
    creator = relationship("User")
    registrations = relationship("Registration", back_populates="event", cascade="all, delete-orphan")
