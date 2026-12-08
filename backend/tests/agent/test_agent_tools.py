import pytest

from app.tools.base import ToolContext, TransientToolError, run_tool
from app.tools.registry import default_registry
from app.tools.services import ServiceError

USER = ToolContext(1, "USER")
ADMIN = ToolContext(2, "ADMIN")
reg = default_registry()


def run(name, args, ctx=USER, **kw):
    return run_tool(reg.get(name), args, ctx, max_retries=2, backoff_s=0, sleep=lambda s: None, **kw)


def test_nine_tools_exist():
    assert sorted(reg.names()) == sorted([
        "search_events", "get_event_details", "check_venue_availability", "register_participant",
        "cancel_registration", "create_event", "update_event", "cancel_event", "search_event_policy"])


def test_user_does_not_see_admin_tools():
    names = {s["function"]["name"] for s in reg.schemas_for("USER")}
    assert not names & {"create_event", "update_event", "cancel_event"}
    assert "create_event" in {s["function"]["name"] for s in reg.schemas_for("ADMIN")}


def test_search_ok(stub):
    r = run("search_events", {"keyword": "AI workshop"})
    assert r.ok and r.data["count"] == 1


def test_validation_error(stub):
    r = run("get_event_details", {"event_id": "abc"})
    assert r.status == "error" and r.code == "invalid_arguments"


def test_user_id_cannot_be_injected(stub):
    r = run("register_participant", {"event_id": 1, "user_id": 999})
    assert r.code == "invalid_arguments"


def test_admin_only_enforced_in_tool(stub):
    r = run("create_event", {"title": "X Event", "date": "2030-01-01", "time": "10:00", "venue_id": 1, "capacity": 5})
    assert r.code == "forbidden"


def test_admin_can_create(stub):
    r = run("create_event", {"title": "New Event", "date": "2030-01-01", "time": "10:00:00",
                             "venue_id": 1, "capacity": 5}, ADMIN)
    assert r.ok and r.data["title"] == "New Event"


def test_admin_cannot_register_as_participant(stub):
    assert run("register_participant", {"event_id": 1}, ADMIN).code == "forbidden"


def test_update_needs_a_field(stub):
    assert run("update_event", {"event_id": 1}, ADMIN).code == "invalid_arguments"


def test_venue_end_before_start(stub):
    r = run("check_venue_availability", {"venue_id": 1, "start": "2030-01-01T12:00", "end": "2030-01-01T10:00"})
    assert r.code == "invalid_arguments"


def test_service_errors_become_clear_messages(stub):
    run("register_participant", {"event_id": 1})
    r = run("register_participant", {"event_id": 1})
    assert r.code == "already_registered" and "already registered" in r.message
    assert run("register_participant", {"event_id": 3}).code == "event_full"
    assert run("get_event_details", {"event_id": 404}).code == "event_not_found"


def test_destructive_requires_confirmation(stub):
    run("register_participant", {"event_id": 1})
    r = run("cancel_registration", {"event_id": 1})
    assert r.status == "confirmation_required"
    assert stub.get_registration_status(1, 1)["registered"] is True
    assert run("cancel_registration", {"event_id": 1}, confirmed=True).ok


def test_transient_failure_is_retried(stub, monkeypatch):
    n = {"c": 0}
    orig = stub.search_events

    def flaky(**kw):
        n["c"] += 1
        if n["c"] < 3:
            raise TransientToolError()
        return orig(**kw)
    monkeypatch.setattr(stub, "search_events", flaky)
    assert run("search_events", {}).ok and n["c"] == 3


def test_transient_gives_up(stub, monkeypatch):
    def boom(**kw):
        raise TimeoutError()
    monkeypatch.setattr(stub, "search_events", boom)
    assert run("search_events", {}).status == "error"


def test_unexpected_exception_never_crashes(stub, monkeypatch):
    def boom(**kw):
        raise RuntimeError("db exploded: secret details")
    monkeypatch.setattr(stub, "search_events", boom)
    r = run("search_events", {})
    assert r.code == "internal_error" and "secret" not in r.message


def test_policy_returns_sources(stub):
    r = run("search_event_policy", {"query": "cancellation policy"})
    assert r.ok and r.data["chunks"][0]["source"]
