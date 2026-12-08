"""Builds the LangGraph graph (the agent loop from the guide):
request -> understand -> decide -> tool -> observe -> (more tools?) -> answer."""
from langgraph.graph import END, START, StateGraph

from .nodes import AgentNodes, route_after_decide, route_after_execute, route_after_pending
from .state import AgentState


def build_graph(nodes: AgentNodes):
    g = StateGraph(AgentState)
    g.add_node("resolve_pending", nodes.resolve_pending)
    g.add_node("classify", nodes.classify)
    g.add_node("decide", nodes.decide)
    g.add_node("execute_tools", nodes.execute_tools)
    g.add_node("finalize", nodes.finalize)

    g.add_edge(START, "resolve_pending")
    g.add_conditional_edges("resolve_pending", route_after_pending, {"finalize": "finalize", "classify": "classify"})
    g.add_edge("classify", "decide")
    g.add_conditional_edges("decide", route_after_decide, {"execute_tools": "execute_tools", "finalize": "finalize"})
    g.add_conditional_edges("execute_tools", route_after_execute, {"decide": "decide", "finalize": "finalize"})
    g.add_edge("finalize", END)
    return g.compile()
