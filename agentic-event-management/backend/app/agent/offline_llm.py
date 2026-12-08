"""Deterministic stand-in for the chat model, used when no OPENAI_API_KEY is configured.

It plays the same role as the LLM inside the LangGraph loop: given the conversation and the tool results
observed so far it either returns the NEXT tool call or a final answer. Everything downstream (tool
execution, confirmation guard, logging, RAG) is the real code path. It understands a fixed set of phrasings;
with an OpenAI key the real model handles free-form language.
"""
import json
import re
import uuid
from datetime import date, timedelta

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.agent import intent as I
from app.agent.context import AgentContext
from app.core.timeutil import APP_TZ, this_weekend

from datetime import datetime

GENERIC = {
    "workshop", "workshops", "event", "events", "session", "sessions", "webinar", "webinars", "seminar",
    "seminars", "available", "first", "one", "this", "that", "the", "a", "an", "it", "me", "for", "to",
    "please", "upcoming", "next", "my", "same", "any", "and", "then", "also", "now", "there", "is", "are",
}
STRIP = re.compile(
    r"\b(find|search( for)?|show( me)?|list|look( for| up)?|register( me)?( for)?|sign me up( for)?|sign up( for)?|"
    r"enrol(l)?( me)?( in| for)?|book( me)?( for)?|reserve|and|then|also|please|can you|could you|i want to|"
    r"i('d| would) like to|what|which|are|is|there|any|this weekend|weekend|today|tomorrow|next week|this week|"
    r"on \d{4}-\d{2}-\d{2}|\d{4}-\d{2}-\d{2}|event\s*#?\d+|#\d+|details( of| about| for)?|tell me (more )?about|"
    r"availability( of| for)?|seats? left( for| in)?|how many (seats|spots)( are)?( left)?( in| for)?)\b|[?.!,]", re.I)


def _call(name: str, args: dict) -> tuple:
    return ("call", name, args)


def _final(text: str) -> tuple:
    return ("final", text)


def _load(content) -> dict:
    try:
        return json.loads(content) if isinstance(content, str) else dict(content)
    except Exception:
        return {"ok": False, "error": str(content)}


def _date_range(text: str) -> tuple[str | None, str | None]:
    t = text.lower()
    today = datetime.now(APP_TZ).date()
    if "weekend" in t:
        a, b = this_weekend(today)
        return a.isoformat(), b.isoformat()
    if "tomorrow" in t:
        d = (today + timedelta(days=1)).isoformat()
        return d, d
    if "today" in t:
        return today.isoformat(), today.isoformat()
    if "next week" in t:
        mon = today + timedelta(days=7 - today.weekday())
        return mon.isoformat(), (mon + timedelta(days=6)).isoformat()
    if "this week" in t:
        return today.isoformat(), (today + timedelta(days=6 - today.weekday())).isoformat()
    m = re.search(r"(\d{4}-\d{2}-\d{2})", t)
    if m:
        return m.group(1), m.group(1)
    return None, None


def _topic(text: str) -> str:
    return re.sub(r"\s+", " ", STRIP.sub(" ", text)).strip()


def _specific_topic(text: str) -> str:
    words = [w for w in re.findall(r"[a-zA-Z0-9]+", _topic(text)) if w.lower() not in GENERIC]
    return " ".join(words)


class OfflineChatModel:
    provider = "offline"

    def __init__(self, ctx: AgentContext):
        self.ctx = ctx

    def bind_tools(self, *_a, **_k):
        return self

    def invoke(self, messages, *_a, **_k) -> AIMessage:
        idx = max(i for i, m in enumerate(messages) if isinstance(m, HumanMessage))
        text = str(messages[idx].content)
        results = [(m.name, _load(m.content)) for m in messages[idx + 1:] if isinstance(m, ToolMessage)]
        kind, a, b = (*self._next(text, results), None)[:3]
        if kind == "call":
            return AIMessage(content="", tool_calls=[
                {"name": a, "args": b, "id": f"call_{uuid.uuid4().hex[:12]}", "type": "tool_call"}])
        return AIMessage(content=a)

    # ------------------------------------------------------------------ planning
    def _event_ref(self, text: str) -> int | None:
        m = I.RE_EVENT_ID.search(text)
        if m:
            return int(m.group(1))
        if self.ctx.recent_event_ids and not _specific_topic(text):
            return self.ctx.recent_event_ids[0]
        return None

    def _next(self, text: str, results: list[tuple[str, dict]]) -> tuple:
        ctx = self.ctx
        if ctx.user_confirmed and ctx.pending and not results:
            return _call(ctx.pending["name"], ctx.pending["args"])
        if results:
            name, res = results[-1]
            if res.get("needs_confirmation") or (not res.get("ok", False)):
                return _final(self._compose(text, results))
            if I.is_affirmative(text):  # a bare "yes" only ever triggers the confirmed action; report its result
                return _final(self._compose(text, results))

        want_policy = bool(I.RE_POLICY.search(text))
        action = (
            "cancel_reg" if I.RE_CANCEL_REG.search(text) else
            "cancel_event" if I.RE_CANCEL_EVENT.search(text) else
            "create" if I.RE_CREATE.search(text) else
            "update" if I.RE_UPDATE.search(text) else
            "register" if I.RE_REGISTER.search(text) else
            "my_regs" if I.RE_MY_REGS.search(text) else None
        )
        if action is None and not want_policy:
            action = ("availability" if I.RE_AVAIL.search(text) else
                      "details" if I.RE_DETAILS.search(text) else
                      "search" if I.RE_SEARCH.search(text) else None)

        names = [n for n, _ in results]
        if want_policy and "search_event_policy" not in names:
            return _call("search_event_policy", {"query": text})
        rest = [(n, r) for n, r in results if n != "search_event_policy"]
        if action is None:
            if want_policy:
                return _final(self._compose(text, results))
            return _final(
                "I can help you find events, check availability, register or cancel, manage events (admins), and "
                "answer questions about our policies. Try: “Find an AI workshop this weekend”.")
        return getattr(self, f"_flow_{action}")(text, rest, results)

    # -- flows ---------------------------------------------------------
    def _search_args(self, text: str, with_dates: bool = True) -> dict:
        args: dict = {}
        q = _topic(text)
        if q:
            args["query"] = q
        if with_dates:
            a, b = _date_range(text)
            if a:
                args["date_from"], args["date_to"] = a, b
        return args

    def _flow_search(self, text, rest, all_results):
        searches = [r for n, r in rest if n == "search_events"]
        if not searches:
            return _call("search_events", self._search_args(text))
        if searches[-1].get("count") == 0 and len(searches) == 1 and "date_from" in self._search_args(text):
            return _call("search_events", self._search_args(text, with_dates=False))
        return _final(self._compose(text, all_results))

    def _flow_register(self, text, rest, all_results):
        ref = self._event_ref(text)
        names = [n for n, _ in rest]
        if "register_participant" in names:
            return _final(self._compose(text, all_results))
        if "check_venue_availability" in names:
            res = rest[names.index("check_venue_availability")][1]
            if res.get("available"):
                return _call("register_participant", {"event_id": res["event_id"]})
            return _final(self._compose(text, all_results))
        if "search_events" in names:
            res = [r for n, r in rest if n == "search_events"][-1]
            if res.get("count") == 0 and len([n for n in names if n == "search_events"]) == 1 and "date_from" in self._search_args(text):
                return _call("search_events", self._search_args(text, with_dates=False))
            pick = next((e for e in res.get("events", []) if e["spots_left"] > 0), None)
            if not pick:
                return _final(self._compose(text, all_results))
            return _call("check_venue_availability", {"event_id": pick["id"]})
        if ref:
            return _call("check_venue_availability", {"event_id": ref})
        return _call("search_events", self._search_args(text))

    def _flow_availability(self, text, rest, all_results):
        ref = self._event_ref(text)
        names = [n for n, _ in rest]
        if "check_venue_availability" in names:
            return _final(self._compose(text, all_results))
        if ref:
            return _call("check_venue_availability", {"event_id": ref})
        if "search_events" in names:
            res = rest[names.index("search_events")][1]
            if res.get("events"):
                return _call("check_venue_availability", {"event_id": res["events"][0]["id"]})
            return _final(self._compose(text, all_results))
        return _call("search_events", self._search_args(text))

    def _flow_details(self, text, rest, all_results):
        ref = self._event_ref(text)
        names = [n for n, _ in rest]
        if "get_event_details" in names:
            return _final(self._compose(text, all_results))
        if ref:
            return _call("get_event_details", {"event_id": ref})
        if "search_events" in names:
            res = rest[names.index("search_events")][1]
            if res.get("events"):
                return _call("get_event_details", {"event_id": res["events"][0]["id"]})
            return _final(self._compose(text, all_results))
        return _call("search_events", self._search_args(text, with_dates=False))

    def _flow_my_regs(self, text, rest, all_results):
        if not rest:
            return _call("get_my_registrations", {})
        return _final(self._compose(text, all_results))

    def _flow_cancel_reg(self, text, rest, all_results):
        names = [n for n, _ in rest]
        if "cancel_registration" in names:
            return _final(self._compose(text, all_results))
        ref = self._event_ref(text)
        if ref:
            return _call("cancel_registration", {"event_id": ref})
        if "get_my_registrations" not in names:
            return _call("get_my_registrations", {})
        regs = [r for r in rest[names.index("get_my_registrations")][1]["registrations"] if r["status"] == "CONFIRMED"]
        if len(regs) == 1:
            return _call("cancel_registration", {"event_id": regs[0]["event_id"]})
        return _final(self._compose(text, all_results))

    def _flow_cancel_event(self, text, rest, all_results):
        if rest:
            return _final(self._compose(text, all_results))
        ref = self._event_ref(text)
        if not ref:
            return _final("Which event should I cancel? Tell me its id, for example “cancel event 12”.")
        return _call("cancel_event", {"event_id": ref})

    def _flow_update(self, text, rest, all_results):
        if rest:
            return _final(self._compose(text, all_results))
        ref = self._event_ref(text)
        args: dict = {}
        if (m := re.search(r"capacity\D{0,12}(\d+)", text, re.I)):
            args["capacity"] = int(m.group(1))
        if (m := re.search(r"(?:title|name|rename\w*(?: it)? to|called)\s*(?:to|as)?\s*[\"“']([^\"”']+)[\"”']", text, re.I)):
            args["title"] = m.group(1)
        if not ref or not args:
            return _final("To update an event tell me its id and what to change, e.g. “set capacity of event 12 to 80” "
                          "or “rename event 12 to 'New title'”.")
        return _call("update_event", {"event_id": ref, **args})

    def _flow_create(self, text, rest, all_results):
        if rest:
            return _final(self._compose(text, all_results))
        title = (re.search(r"(?:titled|called|named)\s*[\"“']([^\"”']+)[\"”']", text, re.I)
                 or re.search(r"[\"“']([^\"”']{3,})[\"”']", text))
        d = re.search(r"(\d{4}-\d{2}-\d{2})", text)
        if not d and "tomorrow" in text.lower():
            d = re.match(r"(.*)", (datetime.now(APP_TZ).date() + timedelta(days=1)).isoformat())
        tm = re.search(r"\b(?:at|from|starting)\s+(\d{1,2}:\d{2})\b", text, re.I)
        hours = re.search(r"for\s+(\d+(?:\.\d+)?)\s*hours?", text, re.I)
        cap = re.search(r"capacity\D{0,12}(\d+)|(\d+)\s*(?:seats|people|participants|attendees)", text, re.I)
        venue = None
        for m in re.finditer(r"\b(?:at|in|venue)\s+(?:the\s+)?([A-Za-z][\w &'\-]*?)(?=\s+(?:with|capacity|for|on|category|starting)\b|[.,]|$)", text):
            if not re.match(r"^\d", m.group(1)):
                venue = m.group(1).strip()
                break
        missing = [n for n, v in (("a title in quotes", title), ("a date (YYYY-MM-DD)", d), ("a start time (HH:MM)", tm),
                                  ("a venue", venue), ("a capacity", cap)) if not v]
        if missing:
            return _final("To create an event I still need: " + ", ".join(missing) + ". Example: “Create an event titled "
                          "'Intro to LLMs' on 2026-12-12 at 10:00 for 2 hours at Main Auditorium with capacity 60”.")
        start = datetime.fromisoformat(f"{d.group(1)}T{int(tm.group(1).split(':')[0]):02d}:{tm.group(1).split(':')[1]}:00")
        end = start + timedelta(hours=float(hours.group(1)) if hours else 2)
        low = text.lower()
        category = next((c.capitalize() for c in ("workshop", "webinar", "seminar", "conference", "meetup", "hackathon", "bootcamp") if c in low), "General")
        return _call("create_event", {
            "title": title.group(1), "category": category, "description": "Created via the AI assistant.",
            "start_time": start.isoformat(), "end_time": end.isoformat(), "venue_name": venue,
            "capacity": int(cap.group(1) or cap.group(2)),
        })

    # ------------------------------------------------------------------ composing the final answer
    def _compose(self, text: str, results: list[tuple[str, dict]]) -> str:
        parts = []
        policy = [(n, r) for n, r in results if n == "search_event_policy"]
        rest = [(n, r) for n, r in results if n != "search_event_policy"]
        if policy:
            parts.append(self._policy(policy[-1][1], text))
        if rest:
            parts.append(self._one(text, rest))
        return "\n\n".join(p for p in parts if p) or "Done."

    @staticmethod
    def _sentences(content: str) -> list[str]:
        lines = [ln.strip() for ln in content.splitlines() if ln.strip()]
        # drop section headings such as "1. Cancelling your registration" or the document title line
        body = [ln for ln in lines if not (re.match(r"^\d+\.\s+[^.]{0,80}$", ln) or (len(ln) < 45 and not re.search(r"[.?!]$", ln)))]
        text = re.sub(r"\s+", " ", " ".join(body))
        text = re.sub(r"(?<=[.!?])\s*\d+\.\s+[A-Z][^.]{0,60}?(?=\s[A-Z])", " ", text)  # inline headings
        return [x.strip() for x in re.split(r"(?<=[.!?])\s+", text) if len(x.strip()) > 25]

    def _policy(self, res: dict, query: str = "") -> str:
        passages = res.get("passages", [])
        if not passages:
            return ("I couldn't find that in the policy documents, so I won't guess. "
                    "Please contact the event organiser for clarification.")
        from app.rag.embeddings import _features
        qf = {f for f in _features(query) if "_" not in f}
        seen, scored = set(), []
        order = 0
        for p in passages[:3]:
            for sent in self._sentences(p["content"]):
                key = sent.lower()
                if key in seen:
                    continue
                seen.add(key)
                overlap = len(qf & {f for f in _features(sent) if "_" not in f})
                scored.append((overlap + p["score"], order, sent, p))
                order += 1
        best = sorted(scored, key=lambda x: (-x[0], x[1]))[:4]
        best.sort(key=lambda x: x[1])
        sources = ", ".join(dict.fromkeys(f"{x[3]['title']} ({x[3]['document']})" for x in best))
        return "From " + sources + ":\n" + "\n".join(f"- {x[2]}" for x in best)

    @staticmethod
    def _event_line(e: dict) -> str:
        seats = f"{e['spots_left']} seats left" if e["spots_left"] else "full"
        return f"- **#{e['id']} {e['title']}** — {e['start']} · {e['venue']} · {seats}"

    def _one(self, text: str, rest: list[tuple[str, dict]]) -> str:
        name, res = rest[-1]
        if res.get("needs_confirmation"):
            return res["message"]
        if not res.get("ok", False):
            return f"I couldn't complete that: {res.get('error', 'unknown error')}."
        if name == "search_events":
            searches = [r for n, r in rest if n == "search_events"]
            if res["count"] == 0:
                return "I couldn't find any matching upcoming events."
            note = ("Nothing matched that exact date range, but these upcoming events match your topic:\n"
                    if len(searches) > 1 else f"I found {res['count']} matching event{'s' if res['count'] != 1 else ''}:\n")
            tail = ("\n\nWant me to register you? Say “register me for this workshop”."
                    if any(e["spots_left"] for e in res["events"]) else "")
            return note + "\n".join(self._event_line(e) for e in res["events"]) + tail
        if name == "get_event_details":
            e = res["event"]
            reg = " You are registered." if e.get("is_registered") else ""
            return (f"**#{e['id']} {e['title']}** ({e['category']}, {e['status'].lower()})\n{e['description']}\n"
                    f"- When: {e['start']}\n- Where: {e['venue']}\n- Seats: {e['spots_left']} of {e['capacity']} left.{reg}")
        if name == "check_venue_availability":
            if res.get("mode") == "venue":
                if res["available"]:
                    return f"{res['venue_name']} is free for that time slot."
                c = res["conflicts"][0] if res["conflicts"] else None
                return f"{res['venue_name']} is not available" + (f": it is booked for “{c['title']}”." if c else ".")
            if res.get("already_registered"):
                return f"You are already registered for “{res['title']}”."
            if res["available"]:
                return f"“{res['title']}” has {res['spots_left']} of {res['capacity']} seats left, so registration is possible."
            reason = "it is full" if res["spots_left"] == 0 else f"it is {res['status'].lower()}"
            return f"“{res['title']}” cannot take registrations: {reason}."
        if name == "register_participant":
            return (f"✅ You're registered for **{res['event']}**. Confirmation number: **#{res['confirmation_number']}**.")
        if name in ("cancel_registration", "cancel_event", "create_event", "update_event"):
            extra = ""
            if name in ("create_event", "update_event"):
                e = res["event"]
                extra = f"\n{self._event_line(e)}"
            return f"✅ {res['message']}{extra}"
        if name == "get_my_registrations":
            regs = res["registrations"]
            if not regs:
                return "You have no registrations yet."
            active = [r for r in regs if r["status"] == "CONFIRMED"]
            if I.RE_CANCEL_REG.search(text):
                if not active:
                    return "You have no active registrations to cancel."
                return ("You have several active registrations. Which one should I cancel? Tell me the event id:\n"
                        + "\n".join(f"- #{r['event_id']} {r['event']}" for r in active))
            return "Your registrations:\n" + "\n".join(
                f"- #{r['event_id']} {r['event']} — {r['status'].lower()} (confirmation #{r['confirmation_number']})" for r in regs)
        return "Done."
