import json
import logging
import time

from langchain_core.messages import AIMessage, SystemMessage, ToolMessage
from sqlalchemy.exc import OperationalError

from app.agent.context import DESTRUCTIVE_TOOLS, AgentContext, confirm_key
from app.agent.intent import detect_intent
from app.agent.prompts import build_system_prompt
from app.agent.state import AgentState
from app.core.config import settings
from app.observability import tracker
from app.services import event_service

log = logging.getLogger("agent.nodes")


class AgentNodes:
    def __init__(self, ctx: AgentContext, llm, tools: dict):
        self.ctx, self.llm, self.tools = ctx, llm, tools
        self._seq = 0

    # 1. Understand the request ------------------------------------------------------
    def understand(self, state: AgentState) -> dict:
        intent = detect_intent(state["message"], has_pending=bool(self.ctx.pending))
        return {"intent": intent, "steps": 0}

    # 2. LLM decides: call a tool or answer --------------------------------------------
    def agent(self, state: AgentState) -> dict:
        messages = [SystemMessage(content=build_system_prompt(self.ctx)), *state["messages"]]
        ai: AIMessage = self.llm.invoke(messages)
        return {"messages": [ai], "steps": state.get("steps", 0) + 1}

    # Conditional edge: another action required? --------------------------------------
    def route(self, state: AgentState) -> str:
        last = state["messages"][-1]
        if getattr(last, "tool_calls", None):
            if state.get("steps", 0) >= settings.agent_max_steps:
                return "finalize"
            return "tools"
        return "finalize"

    # 3. Execute tools through the controlled service layer -------------------------------
    def execute_tools(self, state: AgentState) -> dict:
        ai: AIMessage = state["messages"][-1]
        out_msgs, calls, results, docs = [], [], [], []
        for call in ai.tool_calls:
            name, args = call["name"], dict(call.get("args") or {})
            started = time.perf_counter()
            status, error = "SUCCESS", None
            tool = self.tools.get(name)

            if tool is None:
                result = {"ok": False, "error": f"Unknown tool '{name}'", "code": "unknown_tool"}
                status, error = "ERROR", result["error"]
            elif name in DESTRUCTIVE_TOOLS and not self._is_confirmed(name, args):
                result = self._request_confirmation(name, args)
                status = "NEEDS_CONFIRMATION"
            else:
                result = self._run_with_retry(tool, args)
                if name in DESTRUCTIVE_TOOLS and result.get("ok"):
                    self.ctx.pending = None
                if not result.get("ok", False):
                    status, error = "ERROR", result.get("error")

            latency = int((time.perf_counter() - started) * 1000)
            self._seq += 1
            tracker.record_tool_call(self.ctx.db, self.ctx.run_id, self._seq, name, args, result, status, latency, error)
            if name == "search_event_policy" and result.get("ok"):
                docs.extend(result.get("passages", []))
            calls.append({"name": name, "args": args, "status": status, "latency_ms": latency})
            results.append({"name": name, "result": result})
            out_msgs.append(ToolMessage(content=json.dumps(result, default=str), name=name, tool_call_id=call["id"]))
        return {"messages": out_msgs, "tool_calls": calls, "tool_results": results, "retrieved_documents": docs}

    # 4. Final response -------------------------------------------------------------------
    def finalize(self, state: AgentState) -> dict:
        last = state["messages"][-1]
        text = last.content if isinstance(last, AIMessage) and last.content else ""
        if isinstance(text, list):  # some providers return content blocks
            text = " ".join(b.get("text", "") for b in text if isinstance(b, dict))
        if not text:
            text = ("I wasn't able to finish that request. Please try rephrasing it or "
                    "break it into smaller steps.")
        return {"final_response": text}

    # ---- helpers ----------------------------------------------------------------------
    def _is_confirmed(self, name: str, args: dict) -> bool:
        """Server-side guarantee: a destructive tool runs only if the user confirmed the SAME action
        in the previous turn and this turn's message is an explicit yes. The LLM cannot bypass this."""
        p = self.ctx.pending
        return bool(self.ctx.user_confirmed and p and confirm_key(p["name"], p["args"]) == confirm_key(name, args))

    def _request_confirmation(self, name: str, args: dict) -> dict:
        self.ctx.new_pending = {"name": name, "args": args}
        try:
            title = event_service.get_event(self.ctx.db, int(args.get("event_id", 0))).title
        except Exception:
            self.ctx.db.rollback()
            title = f"event #{args.get('event_id')}"
        what = (f"cancel your registration for “{title}”" if name == "cancel_registration"
                else f"cancel the event “{title}” and release all its registrations")
        return {
            "ok": False, "needs_confirmation": True, "action": name,
            "message": f"⚠️ This will {what}. Reply **yes** to confirm or **no** to keep it.",
        }

    def _run_with_retry(self, tool, args: dict) -> dict:
        for attempt in (1, 2):
            try:
                return tool.invoke(args)
            except OperationalError as exc:  # transient DB problem: roll back and retry once
                self.ctx.db.rollback()
                log.warning("tool %s DB error (attempt %d): %s", tool.name, attempt, exc)
                if attempt == 2:
                    return {"ok": False, "error": "The database is temporarily unavailable. Please try again.", "code": "db_error"}
            except Exception as exc:  # validation errors from bad LLM arguments, unexpected bugs
                self.ctx.db.rollback()
                log.exception("tool %s failed", tool.name)
                return {"ok": False, "error": f"Tool failed: {str(exc)[:200]}", "code": "tool_error"}
        return {"ok": False, "error": "Tool failed", "code": "tool_error"}
