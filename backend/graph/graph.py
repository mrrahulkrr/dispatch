from functools import partial
from langgraph.graph import StateGraph, END

from backend.graph.state import DispatchState
from backend.sections.base import SectionConfig
from backend.graph.nodes import (
    ingest,
    classify,
    summarize,
    impact_analyst,
    verify_citations,
    synthesize,
    hitl_review,
    deliver,
)


def route_after_synthesize(state: DispatchState) -> str:
    """Pause for HITL review only when requested, draft items exist, and not dry_run."""
    if state.require_review and not state.dry_run and state.digest_draft:
        return "hitl_review"
    return "deliver"


def build_graph(config: SectionConfig, checkpointer=None):
    workflow = StateGraph(DispatchState)

    workflow.add_node("ingest", partial(ingest, section_config=config))
    workflow.add_node("classify", partial(classify, section_config=config))
    workflow.add_node("summarize", partial(summarize, section_config=config))
    workflow.add_node("impact_analyst", partial(impact_analyst, section_config=config))
    workflow.add_node("verify_citations", partial(verify_citations, section_config=config))
    workflow.add_node("synthesize", partial(synthesize, section_config=config))
    workflow.add_node("hitl_review", partial(hitl_review, section_config=config))
    workflow.add_node("deliver", partial(deliver, section_config=config))

    workflow.set_entry_point("ingest")
    workflow.add_edge("ingest", "classify")
    workflow.add_edge("classify", "summarize")
    workflow.add_edge("summarize", "impact_analyst")
    workflow.add_edge("impact_analyst", "verify_citations")
    workflow.add_edge("verify_citations", "synthesize")
    workflow.add_conditional_edges(
        "synthesize",
        route_after_synthesize,
        {
            "hitl_review": "hitl_review",
            "deliver": "deliver",
        },
    )
    workflow.add_edge("hitl_review", "deliver")
    workflow.add_edge("deliver", END)

    return workflow.compile(checkpointer=checkpointer)
