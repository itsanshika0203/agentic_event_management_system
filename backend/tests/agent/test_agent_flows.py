from app.agent.llm import LLMReply
from app.agent.nodes import classify_intent
from agent_helpers import call, text_reply, tools_reply

USER = dict(user_id=1, role="USER")
ADMIN = dict(user_id=2, role="ADMIN")


def test_search_flow(make_runner):
    runner, llm = make_runner([tools_reply(call("search_events", keyword="AI workshop")),
                               text_reply("Found #1 AI Workshop.")])
    r = runner.run(message="Find an AI workshop this weekend", **USER)
    assert "AI Workshop" in r.reply and r.run_id and r.session_id
    assert [s.tool for s in r.steps] == ["search_events"] and r.steps[0].status == "ok"


def test_multi_step_search_check_register(make_runner, stub):
    runner, _ = make_runner([
        tools_reply(call("search_events", keyword="AI workshop")),
        tools_reply(call("check_venue_availability", venue_id=1, start="2030-01-01T10:00:00",
                         end="2030-01-01T12:00:00")),
        tools_reply(call("register_participant", event_id=1)),
        text_reply("You are registered for #1 AI Workshop."),
    ])
    r = runner.run(message="Find an AI workshop and register me", **USER)
    assert [s.tool for s in r.steps] == ["search_events", "check_venue_availability", "register_participant"]
    assert stub.get_registration_status(1, 1)["registered"] is True


def test_cancel_needs_confirmation_then_yes(make_runner, stub):
    stub.register(1, 1)
    runner, llm = make_runner([tools_reply(call("cancel_registration", event_id=1))])
    r1 = runner.run(message="Cancel my registration for event 1", **USER)
    assert "confirm" in r1.reply.lower() and r1.steps[0].status == "confirmation_required"
    assert stub.get_registration_status(1, 1)["registered"] is True      # NOT cancelled yet
    r2 = runner.run(message="yes", session_id=r1.session_id, **USER)      # no LLM call needed
    assert stub.get_registration_status(1, 1)["registered"] is False
    assert r2.reply.startswith("Done") and len(llm.calls) == 1


def test_cancel_declined(make_runner, stub):
    stub.register(1, 1)
    runner, _ = make_runner([tools_reply(call("cancel_registration", event_id=1))])
    r1 = runner.run(message="cancel my registration for event 1", **USER)
    r2 = runner.run(message="no", session_id=r1.session_id, **USER)
    assert stub.get_registration_status(1, 1)["registered"] is True and "will not" in r2.reply


def test_yes_without_pending_does_nothing(make_runner, stub):
    runner, _ = make_runner([text_reply("Yes to what? How can I help?")])
    r = runner.run(message="yes", **USER)
    assert r.steps == []


def test_confirmation_cannot_be_hijacked_by_other_user(make_runner, stub):
    stub.register(1, 1)
    runner, _ = make_runner([tools_reply(call("cancel_registration", event_id=1)), text_reply("hi")])
    r1 = runner.run(message="cancel my registration for event 1", **USER)
    # another user reuses the session id -> gets a brand new session, no pending action
    r2 = runner.run(message="yes", session_id=r1.session_id, user_id=5, role="USER")
    assert r2.session_id != r1.session_id
    assert stub.get_registration_status(1, 1)["registered"] is True


def test_admin_cancel_event_confirmation(make_runner, stub):
    runner, _ = make_runner([tools_reply(call("cancel_event", event_id=2))])
    r1 = runner.run(message="cancel event 2", **ADMIN)
    assert stub.events[2]["status"] == "scheduled"
    runner.run(message="yes", session_id=r1.session_id, **ADMIN)
    assert stub.events[2]["status"] == "cancelled"


def test_user_cannot_create_event_even_if_llm_tries(make_runner, stub):
    runner, llm = make_runner([
        tools_reply(call("create_event", title="Hack Event", date="2030-01-01", time="10:00", venue_id=1, capacity=5)),
        text_reply("Sorry, only admins can create events."),
    ])
    r = runner.run(message="create an event", **USER)
    assert r.steps[0].status == "error" and "forbidden" in r.steps[0].summary
    assert len(stub.events) == 3
    names = {t["function"]["name"] for t in llm.calls[0]["tools"]}
    assert "create_event" not in names


def test_admin_creates_event(make_runner, stub):
    runner, _ = make_runner([
        tools_reply(call("create_event", title="Cloud Day", date="2030-05-05", time="09:00", venue_id=1, capacity=20)),
        text_reply("Created #4 Cloud Day.")])
    r = runner.run(message="create Cloud Day", **ADMIN)
    assert r.steps[0].status == "ok" and 4 in stub.events


def test_invalid_args_reported_to_llm_and_user(make_runner):
    runner, llm = make_runner([tools_reply(call("get_event_details", event_id="abc")),
                               text_reply("I need a valid event id.")])
    r = runner.run(message="details of abc", **USER)
    assert r.steps[0].status == "error" and "valid" in r.reply
    assert "invalid_arguments" in llm.calls[1]["messages"][-1]["content"]


def test_full_event_and_unknown_event(make_runner):
    runner, _ = make_runner([tools_reply(call("register_participant", event_id=3)), text_reply("That event is full."),
                             tools_reply(call("get_event_details", event_id=404)), text_reply("Event not found.")])
    r1 = runner.run(message="register me for 3", **USER)
    assert "event_full" in r1.steps[0].summary
    r2 = runner.run(message="details of 404", **USER)
    assert "event_not_found" in r2.steps[0].summary


def test_policy_path(make_runner):
    runner, llm = make_runner([tools_reply(call("search_event_policy", query="cancellation policy")),
                               text_reply("Free up to 24h before (cancellation_policy.pdf).")])
    r = runner.run(message="What is the cancellation policy?", **USER)
    assert r.steps[0].tool == "search_event_policy"
    rec = runner.runlog.runs[r.run_id]
    assert rec.intent == "policy" and rec.tool_calls[0]["tool"] == "search_event_policy"


def test_hybrid_search_policy_register(make_runner, stub):
    runner, _ = make_runner([
        tools_reply(call("search_events", keyword="AI")),
        tools_reply(call("search_event_policy", query="cancellation policy")),
        tools_reply(call("register_participant", event_id=1)),
        text_reply("Registered. Policy: free cancellation up to 24h.")])
    r = runner.run(message="Find the AI workshop, tell me the cancellation policy, then register me", **USER)
    assert [s.tool for s in r.steps] == ["search_events", "search_event_policy", "register_participant"]
    assert runner.runlog.runs[r.run_id].intent == "hybrid"


def test_follow_up_uses_session_memory(make_runner):
    runner, llm = make_runner([tools_reply(call("search_events", keyword="AI")), text_reply("Found AI Workshop #1."),
                               text_reply("ok")])
    r1 = runner.run(message="find AI workshop", **USER)
    runner.run(message="register me for that one", session_id=r1.session_id, **USER)
    system_prompt = llm.calls[-1]["messages"][0]["content"]
    assert "AI Workshop" in system_prompt
    assert any(m.get("content") == "find AI workshop" for m in llm.calls[-1]["messages"])


def test_llm_failure_gives_friendly_message_and_logs(make_runner):
    runner, _ = make_runner([])  # ScriptedLLM raises LLMError
    r = runner.run(message="hello", **USER)
    assert "unavailable" in r.reply.lower()
    assert any("llm_error" in e for e in runner.runlog.runs[r.run_id].errors)


def test_step_limit_stops_loops(make_runner):
    loop = [tools_reply(call("search_events", id=f"c{i}")) for i in range(20)]
    runner, llm = make_runner(loop)
    r = runner.run(message="loop forever", **USER)
    assert len(llm.calls) == runner.settings.agent_max_steps and "step" in r.reply.lower()


def test_empty_llm_reply_has_fallback(make_runner):
    runner, _ = make_runner([LLMReply(content=None)])
    assert runner.run(message="hi", **USER).reply


def test_not_logged_in(make_runner):
    runner, llm = make_runner([])
    r = runner.run(user_id=None, role=None, message="hi")
    assert "log in" in r.reply.lower() and llm.calls == []


def test_run_is_logged(make_runner):
    runner, _ = make_runner([tools_reply(call("search_events")), text_reply("done")])
    r = runner.run(message="show events", **USER)
    rec = runner.runlog.runs[r.run_id]
    assert rec.user_id == 1 and rec.request == "show events" and rec.final_response == "done"
    assert rec.latency_ms is not None and rec.tool_calls[0]["latency_ms"] is not None


def test_tool_crash_does_not_crash_agent(make_runner, stub, monkeypatch):
    monkeypatch.setattr(stub, "search_events", lambda **kw: 1 / 0)
    runner, _ = make_runner([tools_reply(call("search_events")), text_reply("Sorry, search failed.")])
    r = runner.run(message="find events", **USER)
    assert r.reply and r.steps[0].status == "error"


import pytest


@pytest.mark.parametrize("msg,intent", [
    ("Find an AI workshop this weekend", "search"),
    ("What is the cancellation policy?", "policy"),
    ("Is Hall A free on Saturday at 10?", "availability"),
    ("Cancel my registration", "cancel"),
    ("Register me for the AI workshop", "register"),
    ("Find an AI workshop this weekend and register me", "hybrid"),
    ("blah", "other"),
])
def test_intent(msg, intent):
    assert classify_intent(msg) == intent
