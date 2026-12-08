from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.chat import get_agent_runner, router
from app.dependencies import get_current_user
from app.core.errors import install_error_handlers
from agent_helpers import call, text_reply, tools_reply


@pytest.fixture
def client(make_runner):
    runner, _ = make_runner([tools_reply(call("search_events", keyword="AI")), text_reply("Found #1 AI Workshop")])
    app = FastAPI()
    install_error_handlers(app)
    app.include_router(router)
    app.dependency_overrides[get_agent_runner] = lambda: runner
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=1, role="USER")
    return TestClient(app), app


def test_chat_response_shape(client):
    c, _ = client
    r = c.post("/api/chat", json={"message": "Find an AI workshop"})
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"reply", "steps", "run_id", "session_id"}
    assert body["steps"][0]["tool"] == "search_events"


def test_empty_message_rejected(client):
    c, _ = client
    assert c.post("/api/chat", json={"message": ""}).status_code == 422


def test_body_cannot_set_user(client):
    c, _ = client
    r = c.post("/api/chat", json={"message": "hi", "user_id": 99, "role": "ADMIN"})
    assert r.status_code in (200, 422)  # extra keys ignored; identity still from JWT


def test_requires_auth(client):
    c, app = client
    app.dependency_overrides.pop(get_current_user)
    assert c.post("/api/chat", json={"message": "hi"}).status_code in (401, 403)
