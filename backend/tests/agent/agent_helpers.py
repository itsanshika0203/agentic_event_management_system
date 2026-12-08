from app.agent.llm import LLMReply, ToolCallRequest


def call(name, id="c1", **args):
    return ToolCallRequest(id=id, name=name, arguments=args)


def tools_reply(*calls):
    return LLMReply(tool_calls=list(calls))


def text_reply(text):
    return LLMReply(content=text)
