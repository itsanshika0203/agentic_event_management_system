from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models import Role, User


def test_admin_event_lifecycle_with_venue():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            User(id=1, name="Admin", email="admin@example.com", password_hash="unused", role=Role.ADMIN),
            User(id=2, name="User", email="user@example.com", password_hash="unused", role=Role.USER),
        ])
        db.commit()

    def test_db():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = test_db
    try:
        with TestClient(app) as client:
            admin = {"Authorization": f"Bearer {create_access_token(1)}"}
            user = {"Authorization": f"Bearer {create_access_token(2)}"}
            venue_data = {"name": "Main Hall", "capacity": 25, "location": "Campus"}
            assert client.post("/api/venues", json=venue_data, headers=user).status_code == 403
            venue = client.post("/api/venues", json=venue_data, headers=admin)
            assert venue.status_code == 201, venue.text
            venue_id = venue.json()["id"]
            event_data = {
                "title": "AI Workshop", "description": "An introduction", "date": "2099-01-01",
                "time": "10:00", "venue_id": venue_id, "capacity": 12,
            }
            event = client.post("/api/events", json=event_data, headers=admin)
            assert event.status_code == 201, event.text
            assert event.json()["time"] == "10:00"
            assert client.post("/api/events", json=event_data, headers=admin).status_code == 409
            availability = f"/api/venues/{venue_id}/availability?start=2099-01-01T09:00&end=2099-01-01T11:00"
            assert client.get(availability, headers=user).json()["available"] is False
            events = client.get("/api/events?keyword=workshop", headers=user)
            assert events.json()["total"] == 1
            event_url = f"/api/events/{event.json()['id']}"
            assert client.post(f"{event_url}/register", headers=user).status_code == 201
            assert client.get(event_url, headers=user).json()["my_registration_status"] == "REGISTERED"
            cancelled = client.delete(event_url, headers=admin)
            assert cancelled.json()["status"] == "CANCELLED"
            assert client.get(availability, headers=user).json()["available"] is True
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
