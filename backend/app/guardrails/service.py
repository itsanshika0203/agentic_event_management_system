"""Guardrails facade used by the agent runner.

The runner only knows the GuardrailsService protocol, so tests (and
deployments without the optional dependency) can run without NeMo.
NemoGuardrailsService wraps NeMo Guardrails' check() API, which runs ONLY the
input rails or ONLY the output rails and never calls a main LLM for us: the
agent loop (LangGraph) stays in charge of the conversation.
"""
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

log = logging.getLogger("guardrails")

DEFAULT_CONFIG_DIR = Path(__file__).parent / "config"


@dataclass
class GuardResult:
    text: str                      # text to use from now on (possibly masked)
    blocked: bool = False
    modified: bool = False
    rail: str | None = None        # which rail blocked, e.g. "regex check input"
    error: bool = False            # the rail engine itself failed
    latency_ms: int = 0


class GuardrailsService(Protocol):
    def check_input(self, text: str) -> GuardResult: ...
    def check_output(self, user_text: str, reply: str) -> GuardResult: ...


class NemoGuardrailsService:
    def __init__(self, config_path: str | Path = DEFAULT_CONFIG_DIR, fail_open: bool = False):
        from nemoguardrails import Guardrails, RailsConfig

        self._rails = Guardrails(RailsConfig.from_path(str(config_path)))
        self._fail_open = fail_open

    def _run(self, text: str, messages: list[dict], rail_type: str) -> GuardResult:
        from nemoguardrails.rails.llm.options import RailStatus, RailType

        t0 = time.perf_counter()
        try:
            res = self._rails.check(messages, rail_types=[RailType(rail_type)])
        except Exception:  # noqa: BLE001 - a broken rail must not crash the endpoint
            log.exception("guardrails %s check failed", rail_type)
            ms = int((time.perf_counter() - t0) * 1000)
            # fail closed by default: an unchecked message is treated as blocked
            return GuardResult(text=text, blocked=not self._fail_open, error=True, rail="engine_error",
                               latency_ms=ms)
        ms = int((time.perf_counter() - t0) * 1000)
        if res.status == RailStatus.BLOCKED:
            log.warning("guardrails %s blocked by=%s latency_ms=%s", rail_type, res.rail, ms)
            return GuardResult(text=text, blocked=True, rail=res.rail, latency_ms=ms)
        modified = res.status == RailStatus.MODIFIED
        if modified:
            log.info("guardrails %s modified content latency_ms=%s", rail_type, ms)
        return GuardResult(text=res.content if modified else text, modified=modified, latency_ms=ms)

    def check_input(self, text: str) -> GuardResult:
        return self._run(text, [{"role": "user", "content": text}], "input")

    def check_output(self, user_text: str, reply: str) -> GuardResult:
        return self._run(reply, [{"role": "user", "content": user_text},
                                 {"role": "assistant", "content": reply}], "output")


def build_guardrails(settings) -> GuardrailsService | None:
    if not settings.guardrails_enabled:
        return None
    try:
        return NemoGuardrailsService(fail_open=settings.guardrails_fail_open)
    except Exception:  # noqa: BLE001
        log.exception("could not start NeMo Guardrails")
        if settings.guardrails_fail_open:
            return None
        raise
