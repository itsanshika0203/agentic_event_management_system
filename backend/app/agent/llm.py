"""LLM client. The graph only knows the LLMClient protocol, so tests use
ScriptedLLM and no API key is needed."""
import json
from dataclasses import dataclass, field
from typing import Any, Protocol


class LLMError(Exception):
    """LLM unavailable / misconfigured / timed out."""


@dataclass
class ToolCallRequest:
    id: str
    name: str
    arguments: dict[str, Any]


@dataclass
class LLMReply:
    content: str | None = None
    tool_calls: list[ToolCallRequest] = field(default_factory=list)


class LLMClient(Protocol):
    def chat(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> LLMReply: ...


class OpenAIChatClient:
    """OpenAI (or compatible) chat-completions client with tool calling."""

    def __init__(self, api_key: str, model: str, base_url: str | None = None, timeout_s: float = 30.0):
        if not api_key:
            raise LLMError("OPENROUTER_API_KEY is not set")
        try:
            from openai import OpenAI
        except ImportError as exc:  # pragma: no cover
            raise LLMError("openai package is not installed") from exc
        self._client = OpenAI(api_key=api_key, base_url=base_url, timeout=timeout_s)
        self._model = model

    def chat(self, messages, tools):
        kwargs: dict[str, Any] = {"model": self._model, "messages": messages, "temperature": 0}
        if tools:
            kwargs["tools"] = tools
            kwargs["tool_choice"] = "auto"
        try:
            resp = self._client.chat.completions.create(**kwargs)
        except Exception as exc:  # network, auth, rate limit, timeout
            raise LLMError(f"LLM call failed: {type(exc).__name__}") from exc
        msg = resp.choices[0].message
        calls: list[ToolCallRequest] = []
        for tc in msg.tool_calls or []:
            try:
                args = json.loads(tc.function.arguments or "{}")
                if not isinstance(args, dict):
                    raise ValueError
            except ValueError:
                args = {"__invalid_json__": str(tc.function.arguments)[:200]}  # fails validation
            calls.append(ToolCallRequest(tc.id, tc.function.name, args))
        return LLMReply(content=msg.content, tool_calls=calls)


class MissingKeyLLM:
    """Used when no key is configured: every call fails with a clear LLMError."""

    def chat(self, messages, tools):
        raise LLMError("OPENROUTER_API_KEY is not set")


class ScriptedLLM:
    """Test double: returns pre-written replies in order and records calls."""

    def __init__(self, replies: list[LLMReply]):
        self._replies = list(replies)
        self.calls: list[dict[str, Any]] = []

    def chat(self, messages, tools):
        self.calls.append({"messages": [dict(m) for m in messages], "tools": tools})
        if not self._replies:
            raise LLMError("ScriptedLLM has no more replies")
        return self._replies.pop(0)


def build_llm(settings) -> LLMClient:
    if not settings.openrouter_api_key:
        return MissingKeyLLM()
    return OpenAIChatClient(
        settings.openrouter_api_key,
        settings.openrouter_model,
        "https://openrouter.ai/api/v1",
        settings.llm_timeout_s,
    )


def assistant_message(reply: LLMReply) -> dict[str, Any]:
    """Convert an LLMReply with tool calls to an OpenAI-format message."""
    return {
        "role": "assistant",
        "content": reply.content,
        "tool_calls": [
            {"id": c.id, "type": "function",
             "function": {"name": c.name, "arguments": json.dumps(c.arguments, default=str)}}
            for c in reply.tool_calls
        ],
    }
