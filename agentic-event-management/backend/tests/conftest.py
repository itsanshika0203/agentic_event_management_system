import os
from datetime import datetime, timedelta, timezone

# Use a dedicated database so tests never touch real data. Must be set before importing the app.
_BASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://eventuser:eventpass@localhost:5432/eventdb")
TEST_DB = "eventdb_test"
os.environ["DATABASE_URL"] = _BASE_URL.rsplit("/", 1)[0] + f"/{TEST_DB}"
os.environ["LLM_PROVIDER"] = "offline"
os.environ["OPENAI_API_KEY"] = ""

import psycopg  # noqa: E402
import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402


def _ensure_database():
    admin_url = os.environ["DATABASE_URL"].replace("postgresql+psycopg", "postgresql").rsplit("/", 1)[0] + "/postgres"
    with psycopg.connect(admin_url, autocommit=True) as conn:
        if not conn.execute("SELECT 1 FROM pg_database WHERE datname=%s", (TEST_DB,)).fetchone():
            conn.execute(f'CREATE DATABASE "{TEST_DB}"')


_ensure_database()

from app.core.config import BASE_DIR, settings  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Event, Venue  # noqa: E402
from app.models.user import ROLE_ADMIN, ROLE_USER  # noqa: E402
from app.rag import pipeline  # noqa: E402
from app.scripts.generate_documents import generate  # noqa: E402
from app.services import user_service  # noqa: E402

assert settings.database_url.endswith(TEST_DB), "tests must run against the test database"


@pytest.fixture(scope="session", autouse=True)
def _schema(tmp_path_factory):
    cfg = Config(str(BASE_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BASE_DIR / "alembic"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    docs = tmp_path_factory.mktemp("docs")
    generate(docs)
    db = SessionLocal()
    pipeline.ingest_directory(db, docs)
    db.close()
    yield


@pytest.fixture(autouse=True)
def _clean():
    yield
    with engine.begin() as conn:  # ordered DELETEs (not TRUNCATE CASCADE) so the indexed knowledge base survives
        for table in ("tool_calls", "agent_runs", "agent_sessions", "audit_logs", "registrations", "events", "venues", "users"):
            conn.execute(text(f"DELETE FROM {table}"))


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def admin(db):
    return user_service.ensure_user(db, "Admin", "admin@test.com", "Admin@12345", ROLE_ADMIN)


@pytest.fixture
def user(db):
    return user_service.ensure_user(db, "Alice", "alice@test.com", "Alice@12345", ROLE_USER)


@pytest.fixture
def user2(db):
    return user_service.ensure_user(db, "Bob", "bob@test.com", "Bobby@12345", ROLE_USER)


def _headers(client, email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def admin_h(client, admin):
    return _headers(client, "admin@test.com", "Admin@12345")


@pytest.fixture
def user_h(client, user):
    return _headers(client, "alice@test.com", "Alice@12345")


@pytest.fixture
def user2_h(client, user2):
    return _headers(client, "bob@test.com", "Bobby@12345")


@pytest.fixture
def venue(db):
    v = Venue(name="Test Hall", location="Block A", capacity=50)
    db.add(v)
    db.commit()
    return v


def future(days=3, hour=10):
    d = datetime.now(timezone.utc) + timedelta(days=days)
    return d.replace(hour=hour, minute=0, second=0, microsecond=0)


@pytest.fixture
def make_event(db, admin, venue):
    def _make(title="AI Workshop", capacity=2, days=3, hour=10, hours=2, category="Workshop", venue_id=None):
        start = future(days, hour)
        e = Event(title=title, description="Hands-on AI session", category=category, start_time=start,
                  end_time=start + timedelta(hours=hours), venue_id=venue_id or venue.id, capacity=capacity,
                  created_by=admin.id)
        db.add(e)
        db.commit()
        return e
    return _make
