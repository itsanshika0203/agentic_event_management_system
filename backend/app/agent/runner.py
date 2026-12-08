"""AgentRunner: one call = one chat turn. Owns session memory, run id,
latency and run logging, and guarantees the endpoint never crashes."""
import logging
import time
import uuid

from app.tools.registry import ToolRegistry, default_registry

from .graph import build_graph
from .llm import LLMClient
from .memory import InMemorySessionStore, SessionStore
from .nodes import AgentNodes
from .prompts import FALLBACK_CRASH, NOT_LOGGED_IN, build_system_prompt
from .runlog import LoggingRunLogger, RunLogger
from .schemas import ChatResponse, Step

log = logging.getLogger("agent")


class AgentRunner:
    def __init__(self, llm: LLMClient, settings, memory: SessionStore | None = None,
                 runlog: RunLogger | None = None, registry: ToolRegistry | None = None):
        self.settings = settings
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
        self.runlog.start_run(run_id, session.session_id, user_id, message)
        state = {
            "run_id": run_id, "session_id": session.session_id, "user_id": user_id, "role": role,
            "message": message, "intent": "other",
            "messages": [{"role": "system", "content": build_system_prompt(role, session.context)},
                         *session.history, {"role": "user", "content": message}],
            "tool_calls": [], "tool_results": [], "retrieved_documents": [], "steps": [],
            "requested_calls": [], "iterations": 0, "errors": [], "context": dict(session.context),
            "pending_action": session.pending_action, "awaiting_confirmation": False, "handled": False,
            "final_response": "",
        }
        try:
            out = self.graph.invoke(state, config={"recursion_limit": 60})
        except Exception:  # noqa: BLE001 - never crash the endpoint
            log.exception("agent graph crashed run_id=%s", run_id)
            out = {**state, "final_response": FALLBACK_CRASH, "errors": [*state["errors"], "graph_crash"]}

        reply = out.get("final_response") or FALLBACK_CRASH
        session.history += [{"role": "user", "content": message}, {"role": "assistant", "content": reply}]
        session.context = out.get("context", session.context)
        session.pending_action = out.get("pending_action")
        self.memory.save(session)

        latency_ms = int((time.perf_counter() - t0) * 1000)
        self.runlog.finish_run(run_id, reply, out.get("errors", []), latency_ms)
        return ChatResponse(reply=reply, steps=[Step(**s) for s in out.get("steps", [])],
                            run_id=run_id, session_id=session.session_id)
