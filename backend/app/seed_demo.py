"""Populate the demo catalog and index the bundled policy documents."""
from datetime import date, datetime, time, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.venues import overlapping_events
from app.core.database import SessionLocal
from app.models import Event, EventStatus, Role, User, Venue
from app.rag.pipeline import ingest_directory

VENUES = {
    "Demo Workshop Hall": ("Campus", 50),
    "Innovation Lab": ("Technology Center · Level 2", 32),
    "Main Auditorium": ("North Campus · Building A", 160),
    "Design Studio": ("Creative Arts Center · Level 1", 40),
    "Courtyard Pavilion": ("Central Campus · Outdoor Plaza", 90),
}

# Dates are offsets from the upcoming Saturday. Times are UTC.
EVENTS = (
    (0, 15, "Demo Workshop Hall", "AI Workshop", "Hands-on introduction to AI agents", 30, 60),
    (0, 10, "Innovation Lab", "Python Data Lab", "Clean, analyze, and visualize a sample event dataset in a guided notebook.", 24, 90),
    (0, 12, "Main Auditorium", "Campus Tech Showcase", "Watch student teams demo prototypes and ask questions about how they built them.", 120, 120),
    (1, 10, "Design Studio", "Design Thinking Sprint", "Work in small groups to turn a campus problem into a testable prototype.", 28, 90),
    (1, 15, "Courtyard Pavilion", "Community Networking Meetup", "Meet organizers, volunteers, and students planning upcoming campus events.", 70, 60),
    (3, 11, "Innovation Lab", "Build Your First REST API", "Create a FastAPI endpoint and learn to test requests, validation, and responses.", 25, 120),
    (4, 14, "Demo Workshop Hall", "Cloud Deployment Clinic", "Bring a project and practice containerizing it and checking service health.", 35, 90),
    (5, 12, "Main Auditorium", "Career Panel: From Campus to Tech", "Hear early-career engineers discuss portfolios, internships, and interviews.", 130, 75),
    (6, 10, "Design Studio", "Accessible Interfaces Workshop", "Test keyboard navigation, contrast, and screen-reader labels on sample designs.", 30, 90),
    (7, 11, "Innovation Lab", "Search and Retrieval Lab", "Index sample documents and compare keyword and vector search results.", 24, 90),
    (8, 13, "Courtyard Pavilion", "Student Clubs Open House", "Explore student clubs, meet their organizers, and learn how to join.", 80, 120),
    (10, 15, "Demo Workshop Hall", "Project Demo Practice", "Present a short project walkthrough and get structured peer feedback.", 35, 75),
)


def seed_catalog(db: Session, admin: User, today: date) -> tuple[int, int]:
    venues = {}
    venue_count = event_count = 0
    for name, (location, capacity) in VENUES.items():
        venue = db.scalar(select(Venue).where(Venue.name == name).order_by(Venue.id).limit(1))
        if venue is None:
            venue = Venue(name=name, location=location, capacity=capacity)
            db.add(venue)
            db.flush()
            venue_count += 1
        venues[name] = venue

    saturday = today + timedelta(days=(5 - today.weekday()) % 7)
    for offset, hour, venue_name, title, description, capacity, duration in EVENTS:
        venue = venues[venue_name]
        day = saturday + timedelta(days=offset)
        start = datetime.combine(day, time(hour))
        existing = db.scalar(select(Event.id).where(
            Event.title == title, Event.venue_id == venue.id, Event.date == day,
        ).limit(1))
        if existing is not None or overlapping_events(db, venue.id, start, start + timedelta(minutes=duration)):
            continue
        db.add(Event(title=title, description=description, date=day, time=start.time(),
                     duration_minutes=duration, venue_id=venue.id, capacity=min(capacity, venue.capacity),
                     status=EventStatus.SCHEDULED, created_by=admin.id))
        db.flush()
        event_count += 1
    return venue_count, event_count


def main():
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.role == Role.ADMIN).order_by(User.id).limit(1))
        if admin is None:
            raise SystemExit("Start the API with SEED_ADMIN_PASSWORD configured before seeding the demo.")
        venues, events = seed_catalog(db, admin, date.today())
        db.commit()
        print(f"Added {venues} demo venues and {events} demo events.")
        documents = Path(__file__).resolve().parents[1] / "documents"
        print(f"Indexed {len(ingest_directory(db, documents))} policy documents.")


if __name__ == "__main__":
    main()
