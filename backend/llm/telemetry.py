import contextvars
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from backend.db.models import RunTelemetry
from backend.db.session import get_async_session

logger = logging.getLogger(__name__)

# Approximate per-1M-token USD pricing for unit economics observability
MODEL_PRICING_PER_1M: Dict[str, tuple[float, float]] = {
    "gemini-3.1-flash-lite": (0.075, 0.30),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-embedding-2": (0.02, 0.0),
    "openai/gpt-oss-20b": (0.075, 0.30),
    "llama-3.1-8b-instant": (0.05, 0.08),
    "nvidia/nemotron-3.5-lightning:free": (0.0, 0.0),
    "meta-llama/llama-3.1-8b-instruct:free": (0.0, 0.0),
}


def compute_usd_cost(model_name: str, prompt_tokens: int, completion_tokens: int) -> float:
    in_rate, out_rate = MODEL_PRICING_PER_1M.get(model_name, (0.10, 0.30))
    return round((prompt_tokens / 1_000_000) * in_rate + (completion_tokens / 1_000_000) * out_rate, 8)


@dataclass
class TelemetryEvent:
    run_id: str
    section_slug: str
    watch_topic: str
    node_name: str
    provider_used: Optional[str] = None
    model_name: Optional[str] = None
    fallback_triggered: bool = False
    retry_count: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    estimated_usd_cost: float = 0.0
    latency_ms: float = 0.0
    status: str = "ok"
    error_detail: Optional[str] = None


@dataclass
class TelemetryCollector:
    run_id: str
    section_slug: str
    watch_topic: str
    current_node: str = "pipeline"
    events: List[TelemetryEvent] = field(default_factory=list)

    def record_llm(
        self,
        provider_used: str,
        model_name: str,
        prompt_tokens: int,
        completion_tokens: int,
        latency_ms: float,
        fallback_triggered: bool = False,
        retry_count: int = 0,
        status: str = "ok",
        error_detail: Optional[str] = None,
    ) -> None:
        cost = compute_usd_cost(model_name, prompt_tokens, completion_tokens)
        self.events.append(
            TelemetryEvent(
                run_id=self.run_id,
                section_slug=self.section_slug,
                watch_topic=self.watch_topic,
                node_name=self.current_node,
                provider_used=provider_used,
                model_name=model_name,
                fallback_triggered=fallback_triggered,
                retry_count=retry_count,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                estimated_usd_cost=cost,
                latency_ms=round(latency_ms, 2),
                status=status,
                error_detail=error_detail,
            )
        )

    def record_node(self, node_name: str, latency_ms: float, status: str = "ok", error_detail: Optional[str] = None) -> None:
        self.events.append(
            TelemetryEvent(
                run_id=self.run_id,
                section_slug=self.section_slug,
                watch_topic=self.watch_topic,
                node_name=node_name,
                latency_ms=round(latency_ms, 2),
                status=status,
                error_detail=error_detail,
            )
        )

    def summary(self) -> Dict[str, Any]:
        total_prompt = sum(e.prompt_tokens for e in self.events)
        total_completion = sum(e.completion_tokens for e in self.events)
        total_cost = round(sum(e.estimated_usd_cost for e in self.events), 6)
        fallbacks = sum(1 for e in self.events if e.fallback_triggered)
        node_latencies = {
            e.node_name: e.latency_ms
            for e in self.events
            if e.provider_used is None and e.latency_ms > 0
        }
        return {
            "run_id": self.run_id,
            "prompt_tokens": total_prompt,
            "completion_tokens": total_completion,
            "total_tokens": total_prompt + total_completion,
            "estimated_usd_cost": total_cost,
            "fallback_count": fallbacks,
            "node_latencies_ms": node_latencies,
        }

    async def flush_to_db(self) -> None:
        if not self.events:
            return
        try:
            async with get_async_session() as db:
                for ev in self.events:
                    db.add(
                        RunTelemetry(
                            run_id=ev.run_id,
                            section_slug=ev.section_slug,
                            watch_topic=ev.watch_topic,
                            node_name=ev.node_name,
                            provider_used=ev.provider_used,
                            model_name=ev.model_name,
                            fallback_triggered=ev.fallback_triggered,
                            retry_count=ev.retry_count,
                            prompt_tokens=ev.prompt_tokens,
                            completion_tokens=ev.completion_tokens,
                            estimated_usd_cost=ev.estimated_usd_cost,
                            latency_ms=ev.latency_ms,
                            status=ev.status,
                            error_detail=ev.error_detail,
                        )
                    )
                await db.commit()
        except Exception as e:
            logger.warning(f"Failed to persist run telemetry: {e}")


_telemetry_var: contextvars.ContextVar[Optional[TelemetryCollector]] = contextvars.ContextVar(
    "dispatch_telemetry_collector", default=None
)


def set_telemetry_collector(collector: Optional[TelemetryCollector]):
    return _telemetry_var.set(collector)


def reset_telemetry_collector(token) -> None:
    _telemetry_var.reset(token)


def get_telemetry_collector() -> Optional[TelemetryCollector]:
    return _telemetry_var.get()


class NodeTimer:
    """Context manager to time a LangGraph node and attribute LLM calls to it."""

    def __init__(self, node_name: str):
        self.node_name = node_name
        self._start = 0.0
        self._prev_node = "pipeline"

    def __enter__(self):
        self._start = time.perf_counter()
        col = get_telemetry_collector()
        if col:
            self._prev_node = col.current_node
            col.current_node = self.node_name
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        elapsed_ms = (time.perf_counter() - self._start) * 1000.0
        col = get_telemetry_collector()
        if col:
            col.record_node(
                self.node_name,
                elapsed_ms,
                status="error" if exc_type else "ok",
                error_detail=str(exc_val)[:300] if exc_val else None,
            )
            col.current_node = self._prev_node
        return False
