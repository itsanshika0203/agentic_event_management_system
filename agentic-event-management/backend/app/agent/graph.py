from langgraph.graph import END, START, StateGraph

from app.agent.context import AgentContext
from app.agent.llm import get_llm
from app.agent.nodes import AgentNodes
from app.agent.state import AgentState
from app.tools import build_tools


def build_graph(ctx: AgentContext):
    """
    START -> understand -> agent --(tool calls?)--> tools -> agent ... (loop until no more actions)
                             \\--(no)--> finalize -> END
    """
    tools = build_tools(ctx)
    llm = get_llm(ctx, list(tools.values()))
    nodes = AgentNodes(ctx, llm, tools)

    g = StateGraph(AgentState)
    g.add_node("understand", nodes.understand)
    g.add_node("agent", nodes.agent)
    g.add_node("tools", nodes.execute_tools)
    g.add_node("finalize", nodes.finalize)
    g.add_edge(START, "understand")
    g.add_edge("understand", "agent")
    g.add_conditional_edges("agent", nodes.route, {"tools": "tools", "finalize": "finalize"})
    g.add_edge("tools", "agent")
    g.add_edge("finalize", END)
    return g.compile()
