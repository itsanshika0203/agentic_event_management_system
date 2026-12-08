from app.agent.context import AgentContext
from app.core.config import settings


def get_llm(ctx: AgentContext, tools: list):
    """Returns a chat model with tools bound. OpenAI when configured, deterministic offline planner otherwise."""
    if settings.use_openai:
        from langchain_openai import ChatOpenAI

        ctx.provider = "openai"
        return ChatOpenAI(model=settings.openai_model, api_key=settings.openai_api_key, temperature=0).bind_tools(tools)
    from app.agent.offline_llm import OfflineChatModel

    ctx.provider = "offline"
    return OfflineChatModel(ctx)
