import sys
import types

import pytest

# Member 1's app.core.security may not be merged yet: provide a stub so the
# chat router imports. Real tests override get_current_user anyway.
try:
    import app.core.security  # noqa: F401
except ImportError:
    from fastapi import HTTPException

    stub = types.ModuleType("app.core.security")

    def get_current_user():  # pragma: no cover
        raise HTTPException(status_code=401, detail="Not authenticated")

    stub.get_current_user = get_current_user
    sys.modules["app.core.security"] = stub

from app.agent.llm import ScriptedLLM
from app.agent.runner import AgentRunner
from app.core.config import Settings
from app.tools import services


@pytest.fixture
def stub():
    svc = services.StubServices()
    services.set_services(svc)
    yield svc
    services.set_services(None)


@pytest.fixture
def settings():
    return Settings(openrouter_api_key="test", agent_max_steps=6, tool_max_retries=2,
                    tool_retry_backoff_s=0, use_stub_services=True)


@pytest.fixture
def make_runner(settings, stub):
    def _make(replies):
        llm = ScriptedLLM(replies)
        return AgentRunner(llm, settings), llm
    return _make
