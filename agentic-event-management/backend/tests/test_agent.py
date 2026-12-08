from app.models import AgentRun, Registration, ToolCall


def chat(client, headers, message, session_id=None):
    r = client.post("/api/chat", json={"message": message, "session_id": session_id}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def tool_names(resp):
    return [t["name"] for t in resp["tool_calls"]]


def test_search_tool_used(client, user_h, make_event):
    make_event("Generative AI Workshop")
    r = chat(client, user_h, "Find an AI workshop")
    assert tool_names(r) == ["search_events"] and "Generative AI Workshop" in r["response"]


def test_multi_step_search_check_register(client, user_h, make_event, db, user):
    e = make_event("Generative AI Workshop")
    r = chat(client, user_h, "Find an AI workshop and register me")
    assert tool_names(r) == ["search_events", "check_venue_availability", "register_participant"]
    assert "registered" in r["response"].lower()
    assert db.query(Registration).filter_by(user_id=user.id, event_id=e.id, status="CONFIRMED").count() == 1


def test_context_across_turns(client, user_h, make_event, db):
    make_event("Generative AI Workshop")
    s = chat(client, user_h, "Find an AI workshop")["session_id"]
    r = chat(client, user_h, "Register me for this workshop", s)
    assert tool_names(r) == ["check_venue_availability", "register_participant"]


def test_full_event_is_not_registered(client, user_h, user2_h, make_event):
    e = make_event(capacity=1)
    client.post(f"/api/events/{e.id}/register", headers=user2_h)
    r = chat(client, user_h, f"Register me for event {e.id}")
    assert "register_participant" not in tool_names(r) and "full" in r["response"].lower()


def test_policy_question_uses_rag_and_cites(client, user_h):
    r = chat(client, user_h, "What is the cancellation policy?")
    assert tool_names(r) == ["search_event_policy"]
    assert "cancellation_policy.pdf" in r["response"]


def test_policy_not_invented_when_unknown(client, user_h):
    r = chat(client, user_h, "What is the policy on bringing a pet dragon to the venue parking")
    assert "pet dragon" not in r["response"].split("won't guess")[0] or "couldn't find" in r["response"]


def test_destructive_action_requires_confirmation(client, user_h, make_event, db, user):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    r = chat(client, user_h, f"Cancel my registration for event {e.id}")
    assert r["needs_confirmation"] and r["tool_calls"][-1]["status"] == "NEEDS_CONFIRMATION"
    assert db.query(Registration).filter_by(status="CONFIRMED").count() == 1  # nothing happened yet
    r2 = chat(client, user_h, "yes", r["session_id"])
    assert "cancelled" in r2["response"].lower()
    assert db.query(Registration).filter_by(status="CONFIRMED").count() == 0


def test_declining_confirmation_keeps_registration(client, user_h, make_event, db):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    r = chat(client, user_h, f"Cancel my registration for event {e.id}")
    r2 = chat(client, user_h, "no", r["session_id"])
    assert "left everything" in r2["response"]
    assert db.query(Registration).filter_by(status="CONFIRMED").count() == 1


def test_yes_without_pending_confirmation_does_not_cancel(client, user_h, make_event, db):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    chat(client, user_h, "yes")
    assert db.query(Registration).filter_by(status="CONFIRMED").count() == 1


def test_non_admin_cannot_create_or_cancel_events_via_agent(client, user_h, make_event, venue):
    r = chat(client, user_h, "Create an event titled 'Hack' on 2030-01-05 at 10:00 for 2 hours at Test Hall with capacity 5")
    assert r["tool_calls"][0]["status"] == "ERROR" and "administrators" in r["response"]
    e = make_event()
    r = chat(client, user_h, f"cancel event {e.id}")
    r = chat(client, user_h, "yes", r["session_id"])
    assert "administrators" in r["response"]


def test_admin_creates_event_via_agent(client, admin_h, venue):
    r = chat(client, admin_h, "Create an event titled 'LLM Agents Workshop' on 2030-01-05 at 10:00 for 2 hours at Test Hall with capacity 25")
    assert tool_names(r) == ["create_event"] and "LLM Agents Workshop" in r["response"]
    # same slot again -> venue conflict surfaced as a normal answer, not a crash
    r = chat(client, admin_h, "Create an event titled 'Clash' on 2030-01-05 at 11:00 for 1 hours at Test Hall with capacity 5")
    assert "already booked" in r["response"]


def test_runs_and_tool_calls_are_logged(client, admin_h, user_h, make_event, db):
    make_event("Generative AI Workshop")
    chat(client, user_h, "Find an AI workshop and register me")
    run = db.query(AgentRun).one()
    assert run.status == "SUCCESS" and run.intent == "REGISTER" and run.latency_ms is not None
    assert [t.name for t in run.tool_calls] == ["search_events", "check_venue_availability", "register_participant"]
    assert all(t.latency_ms is not None and t.input is not None for t in db.query(ToolCall))
    assert client.get("/api/admin/agent-runs", headers=user_h).status_code == 403
    runs = client.get("/api/admin/agent-runs", headers=admin_h).json()
    assert runs[0]["tool_calls"][0]["name"] == "search_events"


def test_sessions_are_private(client, user_h, user2_h):
    s = chat(client, user_h, "Find workshops")["session_id"]
    assert client.get(f"/api/chat/sessions/{s}", headers=user2_h).status_code == 404
    assert len(client.get("/api/chat/sessions/" + s, headers=user_h).json()["messages"]) == 2


def test_dashboard_stats_are_real(client, admin_h, user_h, make_event):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    s = client.get("/api/dashboard/stats", headers=admin_h).json()
    assert s["total_events"] == 1 and s["total_registrations"] == 1 and s["upcoming_events"] == 1
    assert sum(d["registrations"] for d in s["registration_trend"]) == 1
    assert "agent" in s and "agent" not in client.get("/api/dashboard/stats", headers=user_h).json()
