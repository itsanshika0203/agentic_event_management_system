"""AgentRunner: one call = one chat turn. Owns session memory, run id,
latency and run logging, and guarantees the endpoint never crashes."""
import logging
import time
import uuid
from collections import OrderedDict

from app.tools.registry import ToolRegistry, default_registry

from app.guardrails.service import GuardrailsService

from .graph import build_graph
from .llm import LLMClient
from .memory import InMemorySessionStore, SessionStore
from .nodes import AgentNodes
from .prompts import (FALLBACK_CRASH, GUARDRAIL_INPUT_BLOCKED, GUARDRAIL_OUTPUT_BLOCKED,
                      GUARDRAIL_UNAVAILABLE, NOT_LOGGED_IN, build_system_prompt)
from .runlog import LoggingRunLogger, RunLogger
from .schemas import ChatResponse, Step

log = logging.getLogger("agent")


class AgentRunner:
    def __init__(self, llm: LLMClient, settings, memory: SessionStore | None = None,
                 runlog: RunLogger | None = None, registry: ToolRegistry | None = None,
                 guardrails: GuardrailsService | None = None):
        self.settings = settings
        self.guardrails = guardrails
        # latency breakdown per run (bounded), read by the eval harness / debugging
        self.timings: "OrderedDict[str, dict[str, int]]" = OrderedDict()
        self.memory = memory or InMemorySessionStore()
        self.runlog = runlog or LoggingRunLogger()
        self.registry = registry or default_registry()
        self.graph = build_graph(AgentNodes(llm, self.registry, self.runlog, settings))

    def run(self, *, user_id: int | None, role: str | None, message: str,
            session_id: str | None = None) -> ChatResponse:
        run_id = uuid.uuid4().hex
        t0 = time.perf_counter()
        if user_id is None:
            return ChatResponse(reply=NOT_LOGGED_IN, steps=[], run_id=run_id, session_id=session_id or "")
        role = str(getattr(role, "value", role)).upper() if role else None

        session = self.memory.get_or_create(session_id, user_id)

        # INPUT RAIL: runs before anything is stored or sent to the LLM. It may
        # mask sensitive data (card numbers, passwords) or block the turn.
        guard_in = self.guardrails.check_input(message) if self.guardrails else None
        if guard_in is not None and guard_in.blocked:
            reply = GUARDRAIL_UNAVAILABLE if guard_in.error else GUARDRAIL_INPUT_BLOCKED
            # the blocked text is not stored (it may hold secrets); the blocked turn
            # is not added to history so it cannot influence later turns
            self.runlog.start_run(run_id, session.session_id, user_id, f"[blocked by guardrail: {guard_in.rail}]")
            self.runlog.finish_run(run_id, reply, [f"guardrail_input: {guard_in.rail}"],
                                   int((time.perf_counter() - t0) * 1000))
            self._record_timings(run_id, t0, {"guard_in_ms": guard_in.latency_ms})
            return ChatResponse(reply=reply, steps=[], run_id=run_id, session_id=session.session_id)
        if guard_in is not None:
            message = guard_in.text

        guard_ms = {"guard_in_ms": guard_in.latency_ms} if guard_in is not None else {}
        self.runlog.start_run(run_id, session.session_id, user_id, message)
        state = {
            "run_id": run_id, "session_id": session.session_id, "user_id": user_id, "role": role,
            "message": message, "intent": "other",
            "messages": [{"role": "system", "content": build_system_prompt(role, session.context)},
                         *session.history, {"role": "user", "content": message}],
            "tool_calls": [], "tool_results": [], "retrieved_documents": [], "steps": [],
            "requested_calls": [], "iterations": 0, "errors": [], "context": dict(session.context),
            "pending_action": session.pending_action, "awaiting_confirmation": False, "handled": False,
            "final_response": "", "timings": {},
        }
        try:
            out = self.graph.invoke(state, config={"recursion_limit": 60})
        except Exception:  # noqa: BLE001 - never crash the endpoint
            log.exception("agent graph crashed run_id=%s", run_id)
            out = {**state, "final_response": FALLBACK_CRASH, "errors": [*state["errors"], "graph_crash"]}

        reply = out.get("final_response") or FALLBACK_CRASH
        errors = list(out.get("errors", []))

        # OUTPUT RAIL: last stop before the user (and before the reply is saved to history).
        if self.guardrails:
            guard_out = self.guardrails.check_output(message, reply)
            guard_ms["guard_out_ms"] = guard_out.latency_ms
            if guard_out.blocked:
                errors.append(f"guardrail_output: {guard_out.rail}")
                reply = GUARDRAIL_UNAVAILABLE if guard_out.error else GUARDRAIL_OUTPUT_BLOCKED
            else:
                reply = guard_out.text
        session.history += [{"role": "user", "content": message}, {"role": "assistant", "content": reply}]
        session.context = out.get("context", session.context)
        session.pending_action = out.get("pending_action")
        self.memory.save(session)

        latency_ms = int((time.perf_counter() - t0) * 1000)
        self.runlog.finish_run(run_id, reply, errors, latency_ms)
        self._record_timings(run_id, t0, {**guard_ms, **out.get("timings", {})}, latency_ms)
        return ChatResponse(reply=reply, steps=[Step(**s) for s in out.get("steps", [])],
                            run_id=run_id, session_id=session.session_id)

    def _record_timings(self, run_id: str, t0: float, parts: dict[str, int], total_ms: int | None = None) -> None:
        """Keep and log where the time went: guard_in / llm / tools / guard_out.
        `other_ms` is everything else (DB, memory, graph overhead)."""
        total = total_ms if total_ms is not None else int((time.perf_counter() - t0) * 1000)
        timed = sum(parts.get(k, 0) for k in ("guard_in_ms", "llm_ms", "tools_ms", "guard_out_ms"))
        t = {**parts, "total_ms": total, "other_ms": max(total - timed, 0)}
        self.timings[run_id] = t
        while len(self.timings) > 1000:
            self.timings.popitem(last=False)
        log.info("agent_latency run_id=%s %s", run_id, " ".join(f"{k}={v}" for k, v in t.items()))
