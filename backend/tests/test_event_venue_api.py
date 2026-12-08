import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.agent.llm import LLMReply, ScriptedLLM, ToolCallRequest
from app.agent.memory import DatabaseSessionStore
from app.agent.runlog import DatabaseRunLogger
from app.agent.runner import AgentRunner
from app.api.chat import get_agent_runner
from app.core import database
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models import AgentRun, Role, ToolCall, User
from app.rag.pipeline import ingest_file


@pytest.mark.parametrize("database_type", ["sqlite", "pgvector"])
def test_admin_event_lifecycle_with_venue_and_agent(monkeypatch, database_type):
    if database_type == "sqlite":
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
    else:
        url = os.environ.get("PGVECTOR_TEST_DATABASE_URL")
        if not url:
            pytest.skip("Set PGVECTOR_TEST_DATABASE_URL to a migrated disposable database")
        engine = create_engine(url)
    with Session(engine) as db:
        db.add_all([
            User(id=1, name="Admin", email="admin@example.com", password_hash="unused", role=Role.ADMIN),
            User(id=2, name="User", email="user@example.com", password_hash="unused", role=Role.USER),
        ])
        db.commit()
        if database_type == "pgvector":
            ingest_file(db, Path(__file__).resolve().parents[1] / "documents" / "cancellation_policy.pdf")

    def test_db():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = test_db
    monkeypatch.setattr(database, "SessionLocal", lambda: Session(engine))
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
            overlap = {**event_data, "time": "10:30"}
            assert client.post("/api/events", json=overlap, headers=admin).status_code == 409
            availability = f"/api/venues/{venue_id}/availability?start=2099-01-01T09:00&end=2099-01-01T11:00"
            assert client.get(availability, headers=user).json()["available"] is False
            events = client.get("/api/events?keyword=workshop", headers=user)
            assert events.json()["total"] == 1
            event_id = event.json()["id"]
            event_url = f"/api/events/{event_id}"
            replies = [
                LLMReply(tool_calls=[ToolCallRequest("search", "search_events", {"keyword": "workshop"})]),
                LLMReply(content="I found the AI Workshop."),
                LLMReply(tool_calls=[ToolCallRequest("availability", "check_venue_availability", {
                    "venue_id": venue_id, "start": "2099-01-01T11:00:00Z", "end": "2099-01-01T12:00:00Z",
                })]),
                LLMReply(tool_calls=[ToolCallRequest("register", "register_participant", {"event_id": event_id})]),
                LLMReply(content="You are registered."),
            ]
            if database_type == "pgvector":
                replies.extend([
                    LLMReply(tool_calls=[ToolCallRequest("policy", "search_event_policy", {
                        "query": "registration cancellation policy",
                    })]),
                    LLMReply(content="See cancellation_policy.pdf."),
                ])
            replies.append(LLMReply(tool_calls=[
                ToolCallRequest("cancel", "cancel_registration", {"event_id": event_id}),
            ]))
            llm = ScriptedLLM(replies)
            runner = AgentRunner(llm, settings, memory=DatabaseSessionStore(), runlog=DatabaseRunLogger())
            app.dependency_overrides[get_agent_runner] = lambda: runner
            search = client.post("/api/chat", json={"message": "Find the AI workshop"}, headers=user)
            assert search.status_code == 200, search.text
            assert search.json()["steps"][0]["status"] == "ok"
            assert search.json()["steps"][0]["output_summary"]
            chat = client.post("/api/chat", json={
                "message": "Register me for it", "session_id": search.json()["session_id"],
            }, headers=user)
            assert chat.status_code == 200, chat.text
            assert chat.json()["session_id"] == search.json()["session_id"]
            assert [step["tool"] for step in chat.json()["steps"]] == [
                "check_venue_availability", "register_participant",
            ]
            assert all(step["status"] == "ok" for step in chat.json()["steps"])
            assert client.get(event_url, headers=user).json()["my_registration_status"] == "REGISTERED"
            with Session(engine) as db:
                run = db.get(AgentRun, chat.json()["run_id"])
                assert run.status == "ok"
                assert db.query(ToolCall).filter_by(run_id=run.run_id, tool="register_participant").count() == 1
            session_id = chat.json()["session_id"]
            if database_type == "pgvector":
                policy = client.post("/api/chat", json={
                    "message": "What is the cancellation policy?", "session_id": session_id,
                }, headers=user)
                assert policy.status_code == 200, policy.text
                policy_step = policy.json()["steps"][0]
                assert policy_step["status"] == "ok"
                assert not policy_step["output_summary"].startswith("0 ")
                assert "cancellation_policy.pdf" in policy.json()["reply"]
            pending = client.post("/api/chat", json={
                "message": "Cancel my registration", "session_id": session_id,
            }, headers=user)
            assert pending.json()["steps"][0]["status"] == "confirmation_required"
            assert client.get(event_url, headers=user).json()["my_registration_status"] == "REGISTERED"
            logged = client.get(f"/api/admin/agent-runs/{pending.json()['run_id']}", headers=admin)
            assert logged.json()["tool_calls"][0]["status"] == "pending"
            confirmed = client.post("/api/chat", json={"message": "yes", "session_id": session_id}, headers=user)
            assert confirmed.json()["steps"][0]["status"] == "ok"
            assert client.get(event_url, headers=user).json()["my_registration_status"] == "CANCELLED"
            cancelled = client.delete(event_url, headers=admin)
            assert cancelled.json()["status"] == "CANCELLED"
            assert client.get(availability, headers=user).json()["available"] is True
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_agent_runner, None)
        engine.dispose()
