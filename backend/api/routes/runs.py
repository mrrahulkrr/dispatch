import json
import logging
import uuid
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from langgraph.types import Command
from pydantic import BaseModel
from sqlalchemy import text

import backend.api.state as state
from backend.db.session import get_async_session
from backend.llm.telemetry import TelemetryCollector, reset_telemetry_collector, set_telemetry_collector

router = APIRouter()
logger = logging.getLogger(__name__)


class RunRequest(BaseModel):
    watch_topic: str
    require_review: bool = True
    since_timestamp: Optional[str] = None
    deduplicate: bool = False


class ResumeRequest(BaseModel):
    action: Literal["approve", "reject", "edit"] = "approve"
    digest_draft: List[Dict[str, Any]] = []
    synthesis: str = ""


def _build_result_payload(
    run_id: str,
    values: dict,
    is_paused: bool,
    telemetry_summary: Optional[dict] = None,
) -> dict:
    return {
        "type": "result",
        "run_id": run_id,
        "status": "awaiting_review" if is_paused else "completed",
        "region": values.get("region", "US"),
        "watch_topic": values.get("watch_topic", ""),
        "synthesis": values.get("synthesis", ""),
        "digest_draft": values.get("digest_draft", []),
        "rejected_docs": values.get("rejected_docs", []),
        "source_snapshots": values.get("source_snapshots", {}),
        "extracted_entities": values.get("extracted_entities", []),
        "dedup_skipped_count": values.get("dedup_skipped_count", 0),
        "calibrated_threshold": values.get("calibrated_threshold", 0.5),
        "warnings": values.get("warnings", []),
        "embedding_filter_skipped": values.get("embedding_filter_skipped", False),
        "telemetry": telemetry_summary,
    }


def _stream_graph_run(graph, run_id: str, slug: str, watch_topic: str, state_input: Dict[str, Any]):
    """Shared SSE streaming generator with TelemetryCollector lifecycle for region and legacy runs."""
    config = {"configurable": {"thread_id": run_id}}

    async def event_generator():
        collector = TelemetryCollector(run_id=run_id, section_slug=slug, watch_topic=watch_topic)
        token = set_telemetry_collector(collector)
        try:
            async for event in graph.astream(state_input, config, stream_mode="updates"):
                node_name = list(event.keys())[0]
                yield f"data: {json.dumps({'type': 'progress', 'node': node_name})}\n\n"

            graph_state = await graph.aget_state(config)
            is_paused = len(graph_state.next) > 0
            final_payload = _build_result_payload(
                run_id,
                graph_state.values,
                is_paused,
                telemetry_summary=collector.summary(),
            )
            yield f"data: {json.dumps(final_payload)}\n\n"
        except Exception as e:
            logger.error(f"Stream run {run_id} failed: {e}")
            yield f"data: {json.dumps({'type': 'error', 'run_id': run_id, 'detail': str(e)})}\n\n"
        finally:
            reset_telemetry_collector(token)
            await collector.flush_to_db()

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.post("/regions/{region}/sections/{slug}/runs")
async def start_region_run(region: str, slug: str, req: RunRequest):
    """Start a streaming run for an agent in a specific region."""
    region_upper = region.upper()
    if region_upper not in state.REGIONS or slug not in state.CONFIGS.get(region_upper, {}):
        raise HTTPException(status_code=404, detail="Region or section not found")

    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Graph not initialized for this section")

    run_id = f"{slug}:{uuid.uuid4()}"
    state_input: Dict[str, Any] = {
        "section_slug": slug,
        "watch_topic": req.watch_topic,
        "region": region_upper,
        "require_review": req.require_review,
        "deduplicate": req.deduplicate,
    }
    if req.since_timestamp:
        state_input["since_timestamp"] = req.since_timestamp

    return _stream_graph_run(state.graphs[slug], run_id, slug, req.watch_topic, state_input)


@router.get("/regions/{region}/sections/{slug}/runs/{run_id}/draft")
async def get_run_draft(region: str, slug: str, run_id: str):
    """Fetch the paused state (draft) of a run awaiting HITL review."""
    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Graph not found")

    graph = state.graphs[slug]
    config = {"configurable": {"thread_id": run_id}}
    graph_state = await graph.aget_state(config)

    if len(graph_state.next) == 0:
        return {"status": "completed", "digest_draft": [], "synthesis": ""}

    return {
        "status": "awaiting_review",
        "region": graph_state.values.get("region", region.upper()),
        "watch_topic": graph_state.values.get("watch_topic", ""),
        "digest_draft": graph_state.values.get("digest_draft", []),
        "synthesis": graph_state.values.get("synthesis", ""),
        "rejected_docs": graph_state.values.get("rejected_docs", []),
        "source_snapshots": graph_state.values.get("source_snapshots", {}),
    }


@router.post("/regions/{region}/sections/{slug}/runs/{run_id}/resume")
async def resume_run(region: str, slug: str, run_id: str, req: ResumeRequest):
    """Resume a paused graph run with human approval, edits, or rejection."""
    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Graph not found")

    graph = state.graphs[slug]
    config = {"configurable": {"thread_id": run_id}}

    if req.action == "reject":
        resume_val = {"action": "reject", "digest_draft": [], "synthesis": "REJECTED"}
    else:
        resume_val = {
            "action": req.action,
            "digest_draft": req.digest_draft,
            "synthesis": req.synthesis,
        }

    collector = TelemetryCollector(run_id=run_id, section_slug=slug, watch_topic="hitl_resume")
    token = set_telemetry_collector(collector)
    try:
        result = await graph.ainvoke(Command(resume=resume_val), config)
    finally:
        reset_telemetry_collector(token)
        await collector.flush_to_db()

    return {
        "status": "rejected" if req.action == "reject" else "completed",
        "run_id": run_id,
        "approval_status": result.get("approval_status", "approved"),
    }


@router.get("/drafts/pending")
async def list_pending_drafts():
    """List all runs currently paused at hitl_review across all graphs."""
    pending = []
    seen_threads: set[str] = set()

    try:
        async with get_async_session() as db:
            res = await db.execute(text("SELECT DISTINCT thread_id FROM checkpoints"))
            thread_ids = [row[0] for row in res.fetchall()]
    except Exception as e:
        logger.error(f"Failed to query checkpoint thread IDs: {e}")
        return []

    for thread_id in thread_ids:
        if not thread_id or thread_id in seen_threads or ":" not in thread_id:
            continue
        seen_threads.add(thread_id)
        slug = thread_id.split(":")[0]
        graph = state.graphs.get(slug)
        if not graph:
            continue

        try:
            gs = await graph.aget_state({"configurable": {"thread_id": thread_id}})
            if gs and len(gs.next) > 0:
                vals = gs.values or {}
                pending.append({
                    "run_id": thread_id,
                    "slug": slug,
                    "region": vals.get("region", state.FLAT_CONFIGS[slug].region if slug in state.FLAT_CONFIGS else "US"),
                    "watch_topic": vals.get("watch_topic", ""),
                    "item_count": len(vals.get("digest_draft", [])),
                })
        except Exception as e:
            logger.warning(f"Skipping checkpoint check for {thread_id}: {e}")

    return pending


# ---------------------------------------------------------
# Legacy & Synchronous Endpoints (Backward Compatible)
# ---------------------------------------------------------
@router.post("/run")
async def start_run_legacy_alias(region: str = "US", section_slug: str = "policy-radar", req: RunRequest = None):
    """Legacy alias: returns thread_id for EventSource streaming."""
    if not req:
        raise HTTPException(status_code=400, detail="Missing RunRequest body")

    slug = section_slug
    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Graph not initialized for this section")

    run_id = f"{slug}:{uuid.uuid4()}"
    return {
        "thread_id": run_id,
        "watch_topic": req.watch_topic,
        "region": region.upper(),
        "section_slug": section_slug,
    }


@router.get("/stream/{run_id}")
async def stream_run_legacy_alias(run_id: str, watch_topic: str = "", region: str = "US", section_slug: str = ""):
    """Stream endpoint supporting query param watch_topic."""
    slug = section_slug or run_id.split(":")[0]
    graph = state.graphs.get(slug)
    if not graph:
        raise HTTPException(status_code=404, detail="Graph not found")

    state_input = {
        "section_slug": slug,
        "watch_topic": watch_topic,
        "region": region.upper(),
        "require_review": True,
    }
    return _stream_graph_run(graph, run_id, slug, watch_topic, state_input)


@router.post("/sections/{slug}/runs")
async def start_run(slug: str, req: RunRequest):
    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Section not found")

    conf = state.FLAT_CONFIGS.get(slug)
    graph = state.graphs[slug]
    run_id = f"{slug}:{uuid.uuid4()}"
    config = {"configurable": {"thread_id": run_id}}

    state_input = {
        "section_slug": slug,
        "watch_topic": req.watch_topic,
        "region": conf.region if conf else "US",
        "require_review": False,
    }

    result = await graph.ainvoke(state_input, config)
    return {
        "run_id": run_id,
        "status": "completed",
        "synthesis": result.get("synthesis", ""),
        "digest_draft": result.get("digest_draft", []),
        "rejected_docs": result.get("rejected_docs", []),
    }


@router.get("/sections/{slug}/runs/{run_id}")
async def get_run(slug: str, run_id: str):
    if slug not in state.graphs:
        raise HTTPException(status_code=404, detail="Section not found")

    config = {"configurable": {"thread_id": run_id}}
    graph_state = await state.graphs[slug].aget_state(config)
    if not graph_state or not graph_state.values:
        raise HTTPException(status_code=404, detail="Run not found")

    return graph_state.values
