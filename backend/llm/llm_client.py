import asyncio
import logging
import os
import time
from typing import List, Optional, Tuple

from google import genai
from google.genai import types
from groq import AsyncGroq
from openai import AsyncOpenAI
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from backend.llm.telemetry import get_telemetry_collector

logger = logging.getLogger(__name__)

# Global Semaphore to limit concurrent LLM requests and prevent 429 errors
llm_semaphore = asyncio.Semaphore(2)


class EmbeddingUnavailableError(RuntimeError):
    """Raised when embedding generation cannot run (missing API key or upstream failure)."""


def _is_retryable_llm_error(exc: BaseException) -> bool:
    """Retry only transient rate-limit/5xx/network failures; fail over immediately on 4xx config/model errors."""
    if isinstance(exc, ValueError):
        return False
    status_code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    if isinstance(status_code, int) and status_code in (400, 401, 403, 404, 422):
        return False
    msg = str(exc)
    if any(code in msg for code in ("Error code: 400", "Error code: 401", "Error code: 403", "Error code: 404")):
        return False
    return True


def get_gemini_client():
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY not set")
    return genai.Client(api_key=api_key)


def get_groq_client():
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise ValueError("GROQ_API_KEY not set")
    return AsyncGroq(api_key=api_key)


def get_openrouter_client():
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        raise ValueError("OPENROUTER_API_KEY not set")
    return AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
    )


@retry(
    retry=retry_if_exception(_is_retryable_llm_error),
    wait=wait_exponential(multiplier=2, min=5, max=30),
    stop=stop_after_attempt(4),
)
async def call_gemini(
    prompt: str, system_instruction: str = "", json_mode: bool = False
) -> Tuple[str, str, int, int]:
    async with llm_semaphore:
        client = get_gemini_client()
        model_name = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")

        config = types.GenerateContentConfig(temperature=0.2)
        if system_instruction:
            config.system_instruction = system_instruction
        if json_mode:
            config.response_mime_type = "application/json"

        response = await client.aio.models.generate_content(
            model=model_name,
            contents=prompt,
            config=config,
        )
        if not response.text:
            raise ValueError("Empty response from Gemini")
        usage = getattr(response, "usage_metadata", None)
        p_tok = int(getattr(usage, "prompt_token_count", 0) or (len(prompt) // 4))
        c_tok = int(getattr(usage, "candidates_token_count", 0) or (len(response.text) // 4))
        return response.text, model_name, p_tok, c_tok


@retry(
    retry=retry_if_exception(_is_retryable_llm_error),
    wait=wait_exponential(multiplier=2, min=5, max=30),
    stop=stop_after_attempt(4),
)
async def call_groq(
    prompt: str, system_instruction: str = "", json_mode: bool = False
) -> Tuple[str, str, int, int]:
    async with llm_semaphore:
        client = get_groq_client()
        model_name = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")

        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        kwargs = {"model": model_name, "messages": messages, "temperature": 0.2}
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        response = await client.chat.completions.create(**kwargs)
        content = response.choices[0].message.content
        if not content:
            raise ValueError("Empty response from Groq")
        usage = getattr(response, "usage", None)
        p_tok = int(getattr(usage, "prompt_tokens", 0) or (len(prompt) // 4))
        c_tok = int(getattr(usage, "completion_tokens", 0) or (len(content) // 4))
        return content, model_name, p_tok, c_tok


@retry(
    retry=retry_if_exception(_is_retryable_llm_error),
    wait=wait_exponential(multiplier=2, min=5, max=30),
    stop=stop_after_attempt(4),
)
async def call_openrouter(
    prompt: str, system_instruction: str = "", json_mode: bool = False
) -> Tuple[str, str, int, int]:
    async with llm_semaphore:
        client = get_openrouter_client()
        model_name = os.getenv("OPENROUTER_MODEL", "nvidia/nemotron-3.5-lightning:free")

        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        response = await client.chat.completions.create(
            model=model_name,
            messages=messages,
            temperature=0.2,
        )
        content = response.choices[0].message.content
        if not content:
            raise ValueError("Empty response from OpenRouter")
        usage = getattr(response, "usage", None)
        p_tok = int(getattr(usage, "prompt_tokens", 0) or (len(prompt) // 4))
        c_tok = int(getattr(usage, "completion_tokens", 0) or (len(content) // 4))
        return content, model_name, p_tok, c_tok


async def generate_text(
    prompt: str,
    system_instruction: str = "",
    provider_pref: str = "gemini",
    json_mode: bool = False,
) -> str:
    """
    Primary fallback chain: Gemini -> Groq -> OpenRouter
    Records provider, token usage, latency, and failover telemetry when active.
    """
    providers = [
        ("gemini", call_gemini),
        ("groq", call_groq),
        ("openrouter", call_openrouter),
    ]
    if provider_pref == "groq":
        providers = [
            ("groq", call_groq),
            ("gemini", call_gemini),
            ("openrouter", call_openrouter),
        ]

    collector = get_telemetry_collector()
    last_err = None

    for idx, (provider_name, call_fn) in enumerate(providers):
        t0 = time.perf_counter()
        try:
            result = await call_fn(prompt, system_instruction, json_mode=json_mode)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            if isinstance(result, tuple):
                text, model_name, p_tok, c_tok = result
            else:
                text, model_name, p_tok, c_tok = result, provider_name, len(prompt) // 4, len(str(result)) // 4

            if collector:
                collector.record_llm(
                    provider_used=provider_name,
                    model_name=model_name,
                    prompt_tokens=p_tok,
                    completion_tokens=c_tok,
                    latency_ms=elapsed_ms,
                    fallback_triggered=idx > 0,
                    retry_count=idx,
                )
            return text
        except Exception as e:
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            real_err = e
            if hasattr(e, "last_attempt") and e.last_attempt is not None:
                real_err = e.last_attempt.exception()
            logger.warning(f"LLM provider {provider_name} failed: {type(real_err).__name__} - {real_err}")
            if collector:
                collector.record_llm(
                    provider_used=provider_name,
                    model_name=provider_name,
                    prompt_tokens=0,
                    completion_tokens=0,
                    latency_ms=elapsed_ms,
                    fallback_triggered=idx > 0,
                    retry_count=idx,
                    status="error",
                    error_detail=str(real_err)[:250],
                )
            last_err = real_err
            continue

    raise RuntimeError(f"All LLM providers failed. Last error: {last_err}")


@retry(
    retry=retry_if_exception(_is_retryable_llm_error),
    wait=wait_exponential(multiplier=2, min=5, max=30),
    stop=stop_after_attempt(4),
)
async def _embed_single(client, text: str) -> List[float]:
    embed_model = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-2")
    async with llm_semaphore:
        response = await client.aio.models.embed_content(
            model=embed_model,
            contents=text,
        )
        return list(response.embeddings[0].values)


async def get_embeddings(texts: List[str]) -> Optional[List[List[float]]]:
    """Generate embeddings via Gemini. Raises EmbeddingUnavailableError if unavailable."""
    if not texts:
        return []
    try:
        client = get_gemini_client()
    except ValueError as e:
        raise EmbeddingUnavailableError(str(e)) from e

    t0 = time.perf_counter()
    try:
        tasks = [_embed_single(client, t) for t in texts]
        vectors = await asyncio.gather(*tasks)
        collector = get_telemetry_collector()
        if collector:
            est_tokens = sum(max(1, len(t) // 4) for t in texts)
            collector.record_llm(
                provider_used="gemini",
                model_name=os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-2"),
                prompt_tokens=est_tokens,
                completion_tokens=0,
                latency_ms=(time.perf_counter() - t0) * 1000.0,
            )
        return vectors
    except Exception as e:
        real_err = e
        if hasattr(e, "last_attempt") and e.last_attempt is not None:
            real_err = e.last_attempt.exception()
        raise EmbeddingUnavailableError(f"Embedding failed: {real_err}") from real_err


def cosine_similarity(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = sum(x * x for x in a) ** 0.5
    norm_b = sum(x * x for x in b) ** 0.5
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)
