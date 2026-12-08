from datetime import date

from sqlalchemy import func, select, create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import Event, Role, User, Venue
from app.seed_demo import seed_catalog


def test_demo_catalog_fills_database_and_can_be_rerun():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            admin = User(name="Demo admin", email="admin@example.com", password_hash="unused", role=Role.ADMIN)
            db.add(admin)
            db.flush()
            assert seed_catalog(db, admin, date(2030, 1, 7)) == (5, 12)
            assert seed_catalog(db, admin, date(2030, 1, 8)) == (0, 0)
            assert db.scalar(select(func.count()).select_from(Event)) == 12
            assert db.scalar(select(func.count()).select_from(Venue)) == 5
    finally:
        engine.dispose()
