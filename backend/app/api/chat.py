"""POST /api/chat  (contract with Member 4):
request {message, session_id?}  ->  response {reply, steps[], run_id, session_id}
User id and role come from the JWT dependency, never from the body."""
from functools import lru_cache

from fastapi import APIRouter, Depends

from app.agent.llm import build_llm
from app.agent.runner import AgentRunner
from app.agent.schemas import ChatRequest, ChatResponse
from app.core.config import get_settings
from app.dependencies import get_current_user
from app.guardrails.service import build_guardrails
from app.agent.memory import DatabaseSessionStore
from app.agent.runlog import DatabaseRunLogger

router = APIRouter(prefix="/api", tags=["chat"])


@lru_cache
def get_agent_runner() -> AgentRunner:
    settings = get_settings()
    return AgentRunner(build_llm(settings), settings, memory=DatabaseSessionStore(), runlog=DatabaseRunLogger(),
                       guardrails=build_guardrails(settings))


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, user=Depends(get_current_user),
         runner: AgentRunner = Depends(get_agent_runner)) -> ChatResponse:
    # sync endpoint on purpose: FastAPI runs it in a thread pool, so the
    # blocking LLM call does not freeze the event loop.
    return runner.run(user_id=user.id, role=getattr(user.role, "value", user.role),
                      message=req.message, session_id=req.session_id)
