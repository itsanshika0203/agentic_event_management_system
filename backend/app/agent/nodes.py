"""Graph nodes. Flow:
resolve_pending -> classify_intent -> decide(LLM) -> execute_tools -> decide ... -> finalize
Safety lives here and in tools/base.py, NOT in the prompt: destructive tools
never run without a real 'yes' from the user in the next message."""
import re
import time
from typing import Any

from app.tools.base import ToolContext, ToolResult, run_tool
from app.tools.registry import ToolRegistry

from .llm import LLMClient, LLMError, assistant_message
from .prompts import (CONFIRM_TEMPLATE, DECLINED, FALLBACK_EMPTY, FALLBACK_LLM_DOWN,
                      FALLBACK_STEP_LIMIT)
from .runlog import RunLogger
from .state import AgentState

AFFIRM = re.compile(r"^\s*(yes|y|yep|yeah|yup|sure|confirm(ed)?|ok(ay)?|go ahead|do it|please do|proceed)\b", re.I)
NEGATE = re.compile(r"^\s*(no|n|nope|nah|don'?t|do not|stop|never ?mind|abort|cancel that)\b", re.I)

INTENT_PATTERNS: dict[str, re.Pattern] = {k: re.compile(v, re.I) for k, v in {
    "policy": r"\b(policy|policies|refunds?|faq|terms|rules?|dress code)\b",
    "availability": r"(\b(free|available|availability|vacant|booked)\b.*\b(hall|venue|room)\b)"
                    r"|(\b(hall|venue|room)\b.*\b(free|available|availability|booked)\b)",
    "cancel": r"\b(cancel|unregister|withdraw)\b",
    "register": r"\b(register|sign me up|sign up|enrol+|book me|join|rsvp)\b",
    "create": r"\b(create|add|schedule|organi[sz]e|new event)\b",
    "update": r"\b(update|change|reschedule|rename|edit|move)\b",
    "search": r"\b(find|search|show|list|look for|upcoming)\b",
}.items()}


def classify_intent(message: str) -> str:
    """Rule-based hint used for logging and routing stats. The LLM still
    chooses the tools, so a wrong hint can never cause a wrong action."""
    hits = [name for name, pat in INTENT_PATTERNS.items() if pat.search(message)]
    if not hits:
        return "other"
    if len(hits) > 1:
        return "hybrid"
    return hits[0]


def _short(text: str, n: int = 200) -> str:
    return text if len(text) <= n else text[: n - 3] + "..."


def _summarize(result: ToolResult) -> str:
    if result.status == "error":
        return _short(f"{result.code}: {result.message}")
    if result.status == "confirmation_required":
        return "waiting for user confirmation"
    d = result.data
    if isinstance(d, dict) and "count" in d:
        return f"{d['count']} event(s) found"
    if isinstance(d, dict) and "chunks" in d:
        return f"{len(d['chunks'])} policy chunk(s) found"
    if isinstance(d, dict) and "available" in d:
        return "venue available" if d["available"] else "venue NOT available"
    if isinstance(d, dict) and "status" in d:
        return f"status: {d['status']}"
    return "ok"


_LISTS = ("steps", "tool_calls", "tool_results", "errors", "retrieved_documents")


def _working(state: AgentState) -> dict:
    """Copies of the accumulating fields. Nodes edit the copy and RETURN it:
    LangGraph only guarantees updates that a node returns."""
    w: dict[str, Any] = {k: list(state.get(k, [])) for k in _LISTS}
    w["context"] = dict(state.get("context", {}))
    w["run_id"] = state["run_id"]
    return w


def _add_time(state: dict, key: str, t0: float, count_key: str | None = None) -> dict:
    """Return state['timings'] with the time since t0 (ms) added to `key`."""
    t = dict(state.get("timings") or {})
    t[key] = t.get(key, 0) + int((time.perf_counter() - t0) * 1000)
    if count_key:
        t[count_key] = t.get(count_key, 0) + 1
    return t


def _out(w: dict) -> dict:
    return {k: w[k] for k in (*_LISTS, "context")}


class AgentNodes:
    def __init__(self, llm: LLMClient, registry: ToolRegistry, runlog: RunLogger, settings: Any):
        self.llm, self.registry, self.runlog, self.settings = llm, registry, runlog, settings

    # -- helpers
    def _run(self, name: str, args: dict, ctx: ToolContext, confirmed: bool = False):
        tool = self.registry.get(name)
        if tool is None:
            return ToolResult.fail("unknown_tool", f"Unknown tool '{name}'.")
        return run_tool(tool, args, ctx, confirmed=confirmed,
                        max_retries=self.settings.tool_max_retries, backoff_s=self.settings.tool_retry_backoff_s)

    def _record(self, state: dict, name: str, args: dict, result: ToolResult, latency_ms: int) -> None:
        state["steps"].append({"tool": name, "input": args, "status": result.status,
                               "summary": _summarize(result), "latency_ms": latency_ms})
        state["tool_calls"].append({"name": name, "args": args})
        state["tool_results"].append({"name": name, "status": result.status, "data": result.data,
                                      "code": result.code, "message": result.message})
        if result.status == "error":
            state["errors"].append(f"{name}: {result.code}")
        self.runlog.log_tool_call(state["run_id"], {
            "tool": name, "input": args, "output": result.data if result.ok else result.message,
            "status": result.status, "code": result.code, "latency_ms": latency_ms})

    @staticmethod
    def _remember(state: dict, name: str, result: ToolResult) -> None:
        """Session memory so follow-ups like 'register me for that one' work."""
        if not result.ok or not isinstance(result.data, dict):
            return
        if name == "search_events":
            state["context"]["recent_events"] = [
                {"id": e.get("id"), "title": e.get("title"), "date": e.get("date"), "venue_id": e.get("venue_id")}
                for e in result.data.get("events", [])[:5]]
        elif name in ("get_event_details", "create_event", "update_event") and result.data.get("id"):
            d = result.data
            state["context"]["recent_events"] = [
                {"id": d.get("id"), "title": d.get("title"), "date": d.get("date"), "venue_id": d.get("venue_id")}]

    # -- nodes
    def resolve_pending(self, state: AgentState) -> dict:
        """If the previous turn asked 'are you sure?', this message answers it."""
        pending = state.get("pending_action")
        if not pending:
            return {"handled": False}
        msg = state["message"]
        if AFFIRM.match(msg):
            w = _working(state)
            ctx = ToolContext(state.get("user_id"), state.get("role"))
            t0 = time.perf_counter()
            result = self._run(pending["tool"], pending["args"], ctx, confirmed=True)
            self._record(w, pending["tool"], pending["args"], result, int((time.perf_counter() - t0) * 1000))
            self._remember(w, pending["tool"], result)
            if result.ok:
                text = f"Done. Confirmed and completed: {pending['what']}."
            else:
                text = f"I could not do that: {result.message}"
            return {**_out(w), "pending_action": None, "handled": True, "final_response": text,
                    "intent": "cancel"}
        if NEGATE.match(msg):
            return {"pending_action": None, "handled": True, "final_response": DECLINED, "intent": "cancel"}
        return {"pending_action": None, "handled": False}  # user changed topic: drop the pending action

    def classify(self, state: AgentState) -> dict:
        intent = classify_intent(state["message"])
        self.runlog.log_intent(state["run_id"], intent)
        return {"intent": intent}

    def decide(self, state: AgentState) -> dict:
        iterations = state.get("iterations", 0)
        errors = list(state.get("errors", []))
        if iterations >= self.settings.agent_max_steps:
            errors.append("step_limit_reached")
            return {"requested_calls": [], "final_response": FALLBACK_STEP_LIMIT, "errors": errors}
        t0 = time.perf_counter()
        try:
            reply = self.llm.chat(state["messages"], self.registry.schemas_for(state.get("role")))
        except LLMError as exc:
            errors.append(f"llm_error: {exc}")
            return {"requested_calls": [], "final_response": FALLBACK_LLM_DOWN, "errors": errors,
                    "iterations": iterations + 1, "timings": _add_time(state, "llm_ms", t0, "llm_calls")}
        timings = _add_time(state, "llm_ms", t0, "llm_calls")
        if reply.tool_calls:
            messages = list(state["messages"]) + [assistant_message(reply)]
            calls = [{"id": c.id, "name": c.name, "arguments": c.arguments} for c in reply.tool_calls]
            return {"messages": messages, "requested_calls": calls, "iterations": iterations + 1,
                    "timings": timings}
        text = (reply.content or "").strip()
        return {"requested_calls": [], "final_response": text or FALLBACK_EMPTY, "iterations": iterations + 1,
                "timings": timings}

    def execute_tools(self, state: AgentState) -> dict:
        w = _working(state)
        ctx = ToolContext(state.get("user_id"), state.get("role"))
        messages = list(state["messages"])
        batch_t0 = time.perf_counter()
        for call in state.get("requested_calls", []):
            t0 = time.perf_counter()
            result = self._run(call["name"], call["arguments"], ctx)
            latency = int((time.perf_counter() - t0) * 1000)
            self._record(w, call["name"], call["arguments"], result, latency)
            self._remember(w, call["name"], result)
            if call["name"] == "search_event_policy" and result.ok:
                w["retrieved_documents"].extend(result.data.get("chunks", []))
            messages.append({"role": "tool", "tool_call_id": call["id"], "content": result.for_llm()})
            if result.status == "confirmation_required":
                what = result.data["what"]
                pending = {"tool": call["name"], "args": result.data["args"], "what": what}
                return {**_out(w), "messages": messages, "pending_action": pending, "awaiting_confirmation": True,
                        "final_response": CONFIRM_TEMPLATE.format(what=what), "requested_calls": [],
                        "timings": _add_time(state, "tools_ms", batch_t0)}
        return {**_out(w), "messages": messages, "requested_calls": [],
                "timings": _add_time(state, "tools_ms", batch_t0)}

    def finalize(self, state: AgentState) -> dict:
        text = (state.get("final_response") or "").strip() or FALLBACK_EMPTY
        return {"final_response": text}


# -- routing functions (used by graph.py)
def route_after_pending(state: AgentState) -> str:
    return "finalize" if state.get("handled") else "classify"


def route_after_decide(state: AgentState) -> str:
    return "execute_tools" if state.get("requested_calls") else "finalize"


def route_after_execute(state: AgentState) -> str:
    return "finalize" if state.get("awaiting_confirmation") else "decide"
