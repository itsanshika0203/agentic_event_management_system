"""Create a sample event and index the bundled policy documents."""
from datetime import date, time, timedelta
from pathlib import Path

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import Event, Role, User, Venue
from app.rag.pipeline import ingest_directory


def main():
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.role == Role.ADMIN).order_by(User.id).limit(1))
        if admin is None:
            raise SystemExit("Start the API with SEED_ADMIN_PASSWORD configured before seeding the demo.")
        venue = db.scalar(select(Venue).where(Venue.name == "Demo Workshop Hall").limit(1))
        if venue is None:
            venue = Venue(name="Demo Workshop Hall", location="Campus", capacity=50)
            db.add(venue)
            db.flush()
        today = date.today()
        saturday = today + timedelta(days=(5 - today.weekday()) % 7)
        event = db.scalar(select(Event).where(Event.title == "AI Workshop", Event.date == saturday, Event.venue_id == venue.id))
        if event is None:
            db.add(Event(title="AI Workshop", description="Hands-on introduction to AI agents",
                         date=saturday, time=time(15), venue_id=venue.id, capacity=30, created_by=admin.id))
        db.commit()
        documents = Path(__file__).resolve().parents[1] / "documents"
        print(f"Indexed {len(ingest_directory(db, documents))} policy documents.")


if __name__ == "__main__":
    main()
