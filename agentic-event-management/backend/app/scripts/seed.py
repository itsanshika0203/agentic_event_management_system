"""Seeds demo data: python -m app.scripts.seed   (idempotent)"""
from datetime import datetime, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.timeutil import APP_TZ, this_weekend
from app.db.session import SessionLocal
from app.models import Event, Registration, Venue
from app.models.registration import REG_CONFIRMED
from app.models.user import ROLE_ADMIN, ROLE_USER
from app.rag import pipeline
from app.scripts.generate_documents import generate
from app.services import user_service


def at(d, hour: int, minute: int = 0) -> datetime:
    return datetime(d.year, d.month, d.day, hour, minute, tzinfo=APP_TZ)


def run() -> None:
    db = SessionLocal()
    admin = user_service.ensure_user(db, "Admin", settings.seed_admin_email, settings.seed_admin_password, ROLE_ADMIN)
    user = user_service.ensure_user(db, "Demo User", settings.seed_user_email, settings.seed_user_password, ROLE_USER)
    extra = [user_service.ensure_user(db, n, e, "Password@123", ROLE_USER) for n, e in
             (("Asha Rao", "asha@example.com"), ("Rohan Mehta", "rohan@example.com"), ("Priya Nair", "priya@example.com"))]

    if not db.scalar(select(Venue).limit(1)):
        db.add_all([
            Venue(name="Main Auditorium", location="Block A, Ground Floor, Bengaluru", capacity=200,
                  description="Tiered seating, projector and stage."),
            Venue(name="Innovation Lab", location="Block B, 2nd Floor, Bengaluru", capacity=40,
                  description="Hands-on lab with workstations."),
            Venue(name="Conference Room 1", location="Block C, 1st Floor, Bengaluru", capacity=25,
                  description="Meeting room with video conferencing."),
            Venue(name="Open Courtyard", location="Campus Centre, Bengaluru", capacity=120,
                  description="Outdoor space for meetups."),
        ])
        db.commit()

    if not db.scalar(select(Event).limit(1)):
        v = {x.name: x for x in db.scalars(select(Venue))}
        today = datetime.now(APP_TZ).date()
        sat, sun = this_weekend()
        if at(sat, 10) < datetime.now(APP_TZ) + timedelta(hours=2):  # this weekend already (nearly) gone
            sat, sun = sat + timedelta(days=7), sun + timedelta(days=7)
        specs = [
            ("Generative AI Workshop", "Workshop", "Hands-on workshop on building LLM applications with prompts, RAG and agents. Bring a laptop.",
             at(sat, 10), at(sat, 13), "Innovation Lab", 30),
            ("Agentic AI Design Patterns", "Seminar", "Seminar on tool calling, planning and multi-step agent workflows with LangGraph.",
             at(sun, 11), at(sun, 13), "Main Auditorium", 150),
            ("Python for Data Science Bootcamp", "Workshop", "A practical introduction to pandas, plotting and basic machine learning.",
             at(today + timedelta(days=9), 9), at(today + timedelta(days=9), 17), "Innovation Lab", 35),
            ("Cloud Native Meetup", "Meetup", "Evening talks on Kubernetes, observability and platform engineering.",
             at(today + timedelta(days=12), 18), at(today + timedelta(days=12), 20, 30), "Open Courtyard", 100),
            ("Product Management Webinar", "Webinar", "Live session on roadmaps, prioritisation and working with engineers.",
             at(today + timedelta(days=16), 16), at(today + timedelta(days=16), 17, 30), "Conference Room 1", 20),
            ("AI Ethics Panel", "Seminar", "Panel discussion on responsible AI, bias and governance.",
             at(today + timedelta(days=21), 15), at(today + timedelta(days=21), 17), "Main Auditorium", 180),
        ]
        for title, cat, desc, s, e, venue, cap in specs:
            db.add(Event(title=title, category=cat, description=desc, start_time=s, end_time=e,
                         venue_id=v[venue].id, capacity=cap, created_by=admin.id))
        db.commit()
        # a few demo registrations so charts are not empty
        events = list(db.scalars(select(Event).order_by(Event.id)))
        for i, u in enumerate(extra):
            for ev in events[: 3 - (i % 2)]:
                db.add(Registration(user_id=u.id, event_id=ev.id, status=REG_CONFIRMED))
        db.commit()

    generate()
    docs = pipeline.ingest_directory(db, settings.documents_path)
    print(f"Seed complete. Admin: {settings.seed_admin_email} / {settings.seed_admin_password}")
    print(f"User:  {settings.seed_user_email} / {settings.seed_user_password}")
    print(f"Knowledge documents indexed: {len(docs)} (embedding model: {settings.embedding_model_name})")


if __name__ == "__main__":
    run()
