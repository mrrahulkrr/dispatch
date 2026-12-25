from collections import defaultdict
import math
from typing import Any, Dict, List

from fastapi import APIRouter
from sqlalchemy import func, select

from backend.db.models import DeliveryReceipt, Digest, EntityMention, RunTelemetry
from backend.db.session import get_async_session
from mcp_server.resilience import get_all_source_health

router = APIRouter()


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil(pct * len(ordered)) - 1))
    return round(ordered[idx], 2)


@router.get("/telemetry/summary")
async def get_telemetry_summary():
    """Aggregate LLM token usage, USD unit economics, failover rates, node P95 latencies, entities, and delivery receipts."""
    async with get_async_session() as db:
        t_res = await db.execute(select(RunTelemetry).order_by(RunTelemetry.created_at.desc()).limit(1000))
        events = t_res.scalars().all()

        r_res = await db.execute(select(DeliveryReceipt).order_by(DeliveryReceipt.created_at.desc()).limit(300))
        receipts = r_res.scalars().all()

        e_res = await db.execute(
            select(
                EntityMention.entity_name,
                EntityMention.entity_type,
                EntityMention.entity_key,
                func.count(EntityMention.id).label("mention_count"),
            )
            .group_by(EntityMention.entity_name, EntityMention.entity_type, EntityMention.entity_key)
            .order_by(func.count(EntityMention.id).desc())
            .limit(20)
        )
        top_entities = [
            {
                "entity_name": row[0],
                "entity_type": row[1],
                "entity_key": row[2],
                "mention_count": int(row[3]),
            }
            for row in e_res.fetchall()
        ]

        digest_count_res = await db.execute(select(func.count(Digest.id)))
        total_digests = int(digest_count_res.scalar() or 0)

    llm_events = [e for e in events if e.provider_used is not None]
    node_events = [e for e in events if e.provider_used is None]

    run_ids = {e.run_id for e in events}
    total_prompt = sum(e.prompt_tokens for e in llm_events)
    total_completion = sum(e.completion_tokens for e in llm_events)
    total_cost = round(sum(e.estimated_usd_cost for e in llm_events), 6)
    fallbacks = sum(1 for e in llm_events if e.fallback_triggered)
    llm_calls = len(llm_events)

    provider_stats: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"calls": 0, "errors": 0, "tokens": 0, "usd_cost": 0.0, "_latencies": []}
    )
    for ev in llm_events:
        p = provider_stats[ev.provider_used]
        p["calls"] += 1
        if ev.status != "ok":
            p["errors"] += 1
        p["tokens"] += ev.prompt_tokens + ev.completion_tokens
        p["usd_cost"] = round(p["usd_cost"] + ev.estimated_usd_cost, 6)
        p["_latencies"].append(ev.latency_ms)

    provider_breakdown = {}
    for pname, st in provider_stats.items():
        lats = st.pop("_latencies")
        st["avg_latency_ms"] = round(sum(lats) / len(lats), 2) if lats else 0.0
        st["p95_latency_ms"] = _percentile(lats, 0.95)
        provider_breakdown[pname] = st

    node_lat_buckets: Dict[str, List[float]] = defaultdict(list)
    for ev in node_events:
        node_lat_buckets[ev.node_name].append(ev.latency_ms)

    node_latencies = {
        node: {
            "count": len(lats),
            "avg_ms": round(sum(lats) / len(lats), 2),
            "p95_ms": _percentile(lats, 0.95),
        }
        for node, lats in node_lat_buckets.items()
    }

    # Per-run recent summaries
    runs_map: Dict[str, Dict[str, Any]] = {}
    for ev in events:
        if ev.run_id not in runs_map:
            runs_map[ev.run_id] = {
                "run_id": ev.run_id,
                "section_slug": ev.section_slug,
                "watch_topic": ev.watch_topic,
                "tokens": 0,
                "usd_cost": 0.0,
                "fallbacks": 0,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
            }
        if ev.provider_used is not None:
            runs_map[ev.run_id]["tokens"] += ev.prompt_tokens + ev.completion_tokens
            runs_map[ev.run_id]["usd_cost"] = round(runs_map[ev.run_id]["usd_cost"] + ev.estimated_usd_cost, 6)
            if ev.fallback_triggered:
                runs_map[ev.run_id]["fallbacks"] += 1

    receipts_summary: Dict[str, Dict[str, int]] = defaultdict(lambda: {"sent": 0, "skipped": 0, "failed": 0})
    for r in receipts:
        receipts_summary[r.channel][r.status] = receipts_summary[r.channel].get(r.status, 0) + 1

    return {
        "totals": {
            "tracked_runs": len(run_ids),
            "total_digests": total_digests,
            "llm_calls": llm_calls,
            "prompt_tokens": total_prompt,
            "completion_tokens": total_completion,
            "total_tokens": total_prompt + total_completion,
            "total_usd_cost": total_cost,
            "avg_cost_per_run": round(total_cost / len(run_ids), 6) if run_ids else 0.0,
            "fallback_count": fallbacks,
            "fallback_rate": round(fallbacks / llm_calls, 4) if llm_calls else 0.0,
        },
        "provider_breakdown": provider_breakdown,
        "node_latencies": node_latencies,
        "delivery_receipts": dict(receipts_summary),
        "top_entities": top_entities,
        "recent_runs": list(runs_map.values())[:15],
    }


@router.get("/health/sources")
async def get_sources_health():
    """Return circuit breaker state, cache hits, and upstream failure telemetry for every MCP connector."""
    sources = get_all_source_health()
    open_breakers = [name for name, meta in sources.items() if meta.get("state") == "open"]
    return {
        "total_sources": len(sources),
        "open_breakers": open_breakers,
        "sources": sources,
    }
