import time
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, Optional, Tuple


class CircuitOpenError(RuntimeError):
    """Raised when an upstream data source circuit breaker is open."""


@dataclass
class SourceBreakerState:
    source_name: str
    state: str = "closed"  # "closed" | "open" | "half_open"
    failure_count: int = 0
    total_calls: int = 0
    cache_hits: int = 0
    opened_at: Optional[float] = None
    last_latency_ms: Optional[float] = None
    last_error: Optional[str] = None
    last_success_at: Optional[float] = None


_BREAKERS: Dict[str, SourceBreakerState] = {}
_CACHE: Dict[str, Tuple[float, Any]] = {}

FAILURE_THRESHOLD = 3
RECOVERY_TIMEOUT_SECONDS = 60.0
MAX_CACHE_ENTRIES = 256


def get_breaker(source_name: str) -> SourceBreakerState:
    if source_name not in _BREAKERS:
        _BREAKERS[source_name] = SourceBreakerState(source_name=source_name)
    return _BREAKERS[source_name]


def reset_resilience_state() -> None:
    """Clear breaker and cache state (useful in tests)."""
    _BREAKERS.clear()
    _CACHE.clear()


def get_all_source_health() -> Dict[str, Dict[str, Any]]:
    now = time.time()
    snapshot: Dict[str, Dict[str, Any]] = {}
    for name, b in _BREAKERS.items():
        current_state = b.state
        if current_state == "open" and b.opened_at and (now - b.opened_at) >= RECOVERY_TIMEOUT_SECONDS:
            current_state = "half_open"
        snapshot[name] = {
            "source": name,
            "state": current_state,
            "failure_count": b.failure_count,
            "total_calls": b.total_calls,
            "cache_hits": b.cache_hits,
            "last_latency_ms": b.last_latency_ms,
            "last_error": b.last_error,
        }
    return snapshot


async def resilient_source_call(
    source_name: str,
    cache_key: str,
    fn: Callable[[], Awaitable[Any]],
    ttl_seconds: float = 300.0,
) -> Any:
    """
    Execute an upstream connector call protected by a TTL response cache and circuit breaker.
    """
    breaker = get_breaker(source_name)
    now_mono = time.monotonic()
    now_wall = time.time()

    # Check TTL cache first
    if ttl_seconds > 0 and cache_key in _CACHE:
        expires_at, cached_val = _CACHE[cache_key]
        if now_mono < expires_at:
            breaker.cache_hits += 1
            return cached_val
        del _CACHE[cache_key]

    # Check circuit state
    if breaker.state == "open":
        if breaker.opened_at and (now_wall - breaker.opened_at) >= RECOVERY_TIMEOUT_SECONDS:
            breaker.state = "half_open"
        else:
            raise CircuitOpenError(
                f"Circuit breaker OPEN for '{source_name}' after {breaker.failure_count} failures: {breaker.last_error}"
            )

    breaker.total_calls += 1
    t0 = time.perf_counter()
    try:
        result = await fn()
        breaker.last_latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        breaker.failure_count = 0
        breaker.state = "closed"
        breaker.last_error = None
        breaker.last_success_at = now_wall

        if ttl_seconds > 0:
            if len(_CACHE) >= MAX_CACHE_ENTRIES:
                oldest_key = next(iter(_CACHE))
                _CACHE.pop(oldest_key, None)
            _CACHE[cache_key] = (now_mono + ttl_seconds, result)

        return result
    except Exception as e:
        breaker.last_latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        breaker.failure_count += 1
        breaker.last_error = str(e)[:250]
        if breaker.failure_count >= FAILURE_THRESHOLD or breaker.state == "half_open":
            breaker.state = "open"
            breaker.opened_at = now_wall
        raise
