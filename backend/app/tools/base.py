"""Tool framework. Tools hold NO business logic: validate -> call service ->
format. Roles, argument validation, retries and error handling are enforced
here once, for all nine tools."""
import json
import logging
import time
from dataclasses import dataclass
from types import SimpleNamespace
from typing import Any, Callable

from pydantic import BaseModel, ValidationError

log = logging.getLogger("agent.tools")

ADMIN, USER = "ADMIN", "USER"


class ToolError(Exception):
    """A clear, user-safe failure raised by a tool."""

    def __init__(self, message: str, code: str = "tool_error"):
        super().__init__(message)
        self.message, self.code = message, code


class TransientToolError(ToolError):
    """Temporary failure (timeout, connection): the runner retries these."""

    def __init__(self, message: str = "Temporary problem, please retry", code: str = "transient_error"):
        super().__init__(message, code)


@dataclass(frozen=True)
class ToolContext:
    """Identity of the caller. Always built from the JWT, never from text."""
    user_id: int | None
    role: str | None

    def as_user(self) -> SimpleNamespace:
        """Object with .id/.role for services whose signature takes `user`."""
        return SimpleNamespace(id=self.user_id, role=self.role)


@dataclass
class ToolResult:
    status: str  # ok | error | confirmation_required
    data: Any = None
    code: str | None = None
    message: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    @classmethod
    def fail(cls, code: str, message: str) -> "ToolResult":
        return cls("error", None, code, message)

    def for_llm(self, limit: int = 6000) -> str:
        if self.status == "error":
            payload: Any = {"error": {"code": self.code, "message": self.message}}
        else:
            payload = {"status": self.status, "data": self.data}
        text = json.dumps(payload, default=str)
        return text if len(text) <= limit else text[:limit] + '..."truncated"}'


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    args_model: type[BaseModel]
    handler: Callable[[ToolContext, Any], Any]
    roles: frozenset[str] | None = None  # None = everyone (even anonymous)
    destructive: bool = False            # needs explicit user confirmation
    confirm_text: Callable[[Any], str] = lambda a: "do this"

    def allowed(self, ctx: ToolContext) -> bool:
        return self.roles is None or ctx.role in self.roles

    def openai_schema(self) -> dict[str, Any]:
        return {"type": "function", "function": {
            "name": self.name, "description": self.description,
            "parameters": self.args_model.model_json_schema()}}


def _short_validation(exc: ValidationError) -> str:
    parts = []
    for e in exc.errors()[:4]:
        loc = ".".join(str(x) for x in e["loc"]) or "arguments"
        parts.append(f"{loc}: {e['msg']}")
    return "Invalid arguments - " + "; ".join(parts)


def _is_transient(exc: Exception) -> bool:
    return isinstance(exc, (TransientToolError, TimeoutError, ConnectionError))


def run_tool(tool: Tool, raw_args: dict[str, Any], ctx: ToolContext, *, confirmed: bool = False,
             max_retries: int = 2, backoff_s: float = 0.3, sleep=time.sleep) -> ToolResult:
    """Role check -> Pydantic validation -> (confirmation) -> service call with
    limited retries. Never raises."""
    if not tool.allowed(ctx):
        need = " or ".join(sorted(tool.roles or []))
        return ToolResult.fail("forbidden", f"You do not have permission to do this (requires role: {need}).")
    try:
        args = tool.args_model.model_validate(raw_args)
    except ValidationError as exc:
        return ToolResult.fail("invalid_arguments", _short_validation(exc))

    if tool.destructive and not confirmed:
        return ToolResult("confirmation_required",
                          data={"args": args.model_dump(mode="json"), "what": tool.confirm_text(args)})

    attempt = 0
    while True:
        try:
            return ToolResult("ok", data=tool.handler(ctx, args))
        except Exception as exc:  # noqa: BLE001 - tools must never crash the agent
            if _is_transient(exc) and attempt < max_retries:
                attempt += 1
                log.warning("tool %s transient failure, retry %d/%d", tool.name, attempt, max_retries)
                sleep(backoff_s * attempt)
                continue
            return _to_result(tool.name, exc)


def _to_result(tool_name: str, exc: Exception) -> ToolResult:
    if isinstance(exc, ToolError):
        return ToolResult.fail(exc.code, exc.message)
    # Services raise clear errors (HTTPException-like: .detail, optional .code).
    detail = getattr(exc, "detail", None)
    if detail is not None:
        return ToolResult.fail(str(getattr(exc, "code", "service_error")), str(detail))
    msg = str(exc)
    if type(exc).__name__.endswith("Error") and msg and getattr(exc, "user_safe", False):
        return ToolResult.fail("service_error", msg)
    log.exception("tool %s crashed", tool_name)
    return ToolResult.fail("internal_error", "Something went wrong while running that action.")
