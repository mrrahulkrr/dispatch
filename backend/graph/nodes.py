import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt
from sqlalchemy import select

from backend.db.models import (
    DeliveryReceipt,
    Digest,
    DigestFeedback,
    EntityMention,
    HitlEditLog,
    ScheduledRun,
    SeenDocument,
)
from backend.db.session import get_async_session
from backend.graph.state import DispatchState
from backend.graph.verifier import (
    compute_content_hash,
    extract_heuristic_entities,
    normalize_entity_key,
    verify_draft_item,
)
from backend.llm.llm_client import (
    EmbeddingUnavailableError,
    cosine_similarity,
    generate_text,
    get_embeddings,
)
from backend.llm.telemetry import NodeTimer
from backend.mcp_client import MCPToolClient
from backend.sections.base import SectionConfig
from backend.services.delivery import deliver_multi_channel, send_digest_email_async

from mcp_server.tools.arxiv import search_arxiv
from mcp_server.tools.canada_parliament import search_canada_bills
from mcp_server.tools.companies_house import search_companies_house
from mcp_server.tools.congress import get_bill_detail, search_bills
from mcp_server.tools.eu_journal import search_eu_official_journal
from mcp_server.tools.federal_register import (
    search_federal_register,
    search_presidential_documents,
)
from mcp_server.tools.india_markets import search_nse_announcements
from mcp_server.tools.regulations import get_docket_comments, search_regulations
from mcp_server.tools.sec import search_sec_filings
from mcp_server.tools.uk_legislation import (
    search_uk_legislation,
    search_uk_statutory_instruments,
)
from mcp_server.tools.uk_parliament import get_uk_bill_detail, search_uk_bills

logger = logging.getLogger(__name__)

TOOL_REGISTRY = {
    # US Tools
    "search_bills": search_bills,
    "get_bill_detail": get_bill_detail,
    "search_regulations": search_regulations,
    "get_docket_comments": get_docket_comments,
    "search_federal_register": search_federal_register,
    "search_presidential_documents": search_presidential_documents,
    "search_arxiv": search_arxiv,
    "search_sec_filings": search_sec_filings,
    # UK Tools
    "search_uk_bills": search_uk_bills,
    "get_uk_bill_detail": get_uk_bill_detail,
    "search_uk_legislation": search_uk_legislation,
    "search_uk_statutory_instruments": search_uk_statutory_instruments,
    "search_companies_house": search_companies_house,
    # Canada, EU, India
    "search_canada_bills": search_canada_bills,
    "search_eu_official_journal": search_eu_official_journal,
    "search_nse_announcements": search_nse_announcements,
}

# Preserve original identity mapping so test monkeypatches on TOOL_REGISTRY still take precedence
_INITIAL_TOOL_FUNCS = dict(TOOL_REGISTRY)


def _extract_json_object(text: str) -> Dict[str, Any]:
    """Strip markdown code fences safely and parse the JSON object returned by an LLM."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    cleaned = cleaned.strip()
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        parsed = json.loads(match.group(0))
        if isinstance(parsed, dict):
            return parsed
    raise ValueError(f"No valid JSON object found in LLM response: {cleaned[:120]}")


def _normalize_search_results(result: dict) -> list[dict]:
    """Normalize raw tool outputs into a standard document schema."""
    normalized = []

    if "bills" in result:
        for b in result["bills"]:
            normalized.append({
                "id": str(b.get("number", uuid.uuid4())),
                "source": "congress",
                "title": b.get("title", "No Title"),
                "date": b.get("updateDate", ""),
                "url": b.get("url", ""),
                "raw_text": json.dumps(b),
            })
    elif "uk_bills" in result:
        for b in result["uk_bills"]:
            normalized.append({
                "id": str(b.get("billId", uuid.uuid4())),
                "source": "uk_parliament",
                "title": b.get("title", "No Title"),
                "date": b.get("lastUpdate", ""),
                "url": b.get("url", ""),
                "raw_text": f"{b.get('title', '')}\n{b.get('summary', '')}\nHouse: {b.get('currentHouse', '')}\nIs Act: {b.get('isAct', False)}\n{json.dumps(b)}",
            })
    elif "data" in result:
        for d in result["data"]:
            attrs = d.get("attributes", {})
            normalized.append({
                "id": d.get("id", str(uuid.uuid4())),
                "source": "regulations",
                "title": attrs.get("title", "No Title"),
                "date": attrs.get("lastModifiedDate", ""),
                "url": attrs.get("fileUrl", f"https://www.regulations.gov/document/{d.get('id')}"),
                "raw_text": json.dumps(attrs),
            })
    elif "results" in result:
        source_hint = result.get("source", "")
        for r in result["results"]:
            doc_id = r.get("document_number") or r.get("id") or r.get("company_number") or str(uuid.uuid4())
            title = r.get("title", "No Title")
            date = r.get("publication_date") or r.get("published") or r.get("updated") or r.get("date_of_creation", "")
            url = r.get("html_url") or r.get("link") or r.get("url", "")
            abstract = r.get("abstract") or r.get("summary") or r.get("address", "")

            if "legislation.gov.uk" in source_hint:
                source = "uk_legislation"
            elif "company_number" in r:
                source = "companies_house"
            elif "sec.gov" in str(url):
                source = "sec_edgar"
            elif "summary" in r and "link" in r:
                source = "arxiv"
            else:
                source = "federal_register"

            normalized.append({
                "id": str(doc_id),
                "source": source,
                "title": title,
                "date": date,
                "url": url,
                "raw_text": str(abstract) + "\n" + json.dumps(r),
            })
    elif "canada_bills" in result:
        for b in result["canada_bills"]:
            normalized.append({
                "id": str(b.get("number", uuid.uuid4())),
                "source": "canada_parliament",
                "title": b.get("title", "No Title"),
                "date": b.get("session", ""),
                "url": b.get("url", ""),
                "raw_text": f"{b.get('title', '')}\nStatus: {b.get('status', '')}\n{json.dumps(b)}",
            })
    elif "eu_journal_entries" in result:
        for j in result["eu_journal_entries"]:
            normalized.append({
                "id": str(uuid.uuid4()),
                "source": "eu_journal",
                "title": j.get("title", "No Title"),
                "date": j.get("published", ""),
                "url": j.get("link", ""),
                "raw_text": f"{j.get('title', '')}\n{j.get('description', '')}",
            })
    elif "nse_announcements" in result:
        for a in result["nse_announcements"]:
            normalized.append({
                "id": str(uuid.uuid4()),
                "source": "nse_india",
                "title": f"{a.get('symbol', 'UNKNOWN')} - {a.get('subject', 'No Subject')}",
                "date": a.get("broadcast_date", ""),
                "url": a.get("attachment", ""),
                "raw_text": f"Company: {a.get('company_name', '')}\nSubject: {a.get('subject', '')}\nDetails: {a.get('details', '')}",
            })

    return normalized


async def _get_seen_hashes(section_slug: str, watch_topic: str, hashes: List[str]) -> set[str]:
    """Look up previously seen content hashes in PostgreSQL safely."""
    if not hashes:
        return set()
    try:
        async with get_async_session() as db:
            if not hasattr(db, "execute"):
                return set()
            stmt = select(SeenDocument.content_hash).where(
                SeenDocument.section_slug == section_slug,
                SeenDocument.watch_topic == watch_topic,
                SeenDocument.content_hash.in_(hashes),
            )
            res = await db.execute(stmt)
            return {row[0] for row in res.fetchall()}
    except Exception as e:
        logger.debug(f"SeenDocument lookup skipped: {e}")
        return set()


async def _calibrate_threshold(section_slug: str, watch_topic: str, base_threshold: float = 0.5) -> float:
    """Adapt cosine similarity cutoff in [0.35, 0.70] from recent user feedback."""
    try:
        async with get_async_session() as db:
            if not hasattr(db, "execute"):
                return base_threshold
            stmt = (
                select(DigestFeedback.rating)
                .where(
                    DigestFeedback.section_slug == section_slug,
                    DigestFeedback.watch_topic == watch_topic,
                )
                .order_by(DigestFeedback.created_at.desc())
                .limit(50)
            )
            res = await db.execute(stmt)
            ratings = [row[0] for row in res.fetchall()]
    except Exception as e:
        logger.debug(f"Threshold calibration lookup skipped: {e}")
        return base_threshold

    if not ratings:
        return base_threshold

    recovered = sum(1 for r in ratings if r == "recovered_false_negative")
    useful = sum(1 for r in ratings if r == "useful")
    not_rel = sum(1 for r in ratings if r == "not_relevant")

    delta = 0.0
    if recovered >= 2 and recovered > not_rel:
        delta = -0.03 * (recovered - not_rel)
    elif not_rel >= 2 and not_rel > (useful + recovered):
        delta = 0.03 * (not_rel - (useful + recovered))

    calibrated = max(0.35, min(0.70, round(base_threshold + delta, 4)))
    if calibrated != base_threshold:
        logger.info(f"Calibrated similarity threshold for {section_slug}/{watch_topic}: {base_threshold} -> {calibrated}")
    return calibrated


async def ingest(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    with NodeTimer("ingest"):
        raw_docs: list[dict] = []
        rejected_docs: list[dict] = list(state.rejected_docs)
        warnings: list[str] = list(state.warnings)
        source_snapshots: dict[str, dict[str, Any]] = dict(state.source_snapshots)
        dedup_skipped = state.dedup_skipped_count
        search_tools = [t for t in section_config.mcp_tools if t.startswith("search_")]

        # Honor patched TOOL_REGISTRY in tests; otherwise use MCPToolClient (HTTP -> stdio -> resilient registry)
        registry_override = {
            k: v for k, v in TOOL_REGISTRY.items() if _INITIAL_TOOL_FUNCS.get(k) is not v
        }
        mcp_client = MCPToolClient(registry_override=registry_override or None)

        async def _run_tool(tool_name: str):
            try:
                res = await mcp_client.call_tool(tool_name, {"query": state.watch_topic})
                return tool_name, res, None
            except KeyError:
                logger.warning(f"Tool {tool_name} not found in MCP or registry")
                return tool_name, None, f"Tool '{tool_name}' not registered"
            except Exception as e:
                logger.error(f"Error calling {tool_name}: {e}")
                return tool_name, None, str(e)

        tool_outcomes = await asyncio.gather(*[_run_tool(t) for t in search_tools])
        for tool_name, result, err in tool_outcomes:
            if err:
                warnings.append(f"{tool_name}: {err}")
                continue
            if isinstance(result, dict):
                if result.get("warning"):
                    warnings.append(f"{tool_name}: {result['warning']}")
                if result.get("error"):
                    warnings.append(f"{tool_name}: {result['error']}")
                raw_docs.extend(_normalize_search_results(result))

        # Attach deterministic hashes & source snapshots
        for doc in raw_docs:
            doc["content_hash"] = compute_content_hash(doc)
            source_snapshots[str(doc["id"])] = {
                "id": str(doc["id"]),
                "title": doc["title"],
                "source": doc.get("source", ""),
                "url": doc.get("url", ""),
                "date": doc.get("date", ""),
                "raw_text": (doc.get("raw_text") or "")[:4500],
            }

        # Incremental Ingestion Filter
        if state.since_timestamp:
            try:
                from dateutil.parser import parse as parse_date

                since = (
                    state.since_timestamp.replace(tzinfo=None)
                    if state.since_timestamp.tzinfo
                    else state.since_timestamp
                )
                filtered = []
                for doc in raw_docs:
                    if not doc.get("date"):
                        filtered.append(doc)
                        continue
                    try:
                        doc_date = parse_date(str(doc["date"])).replace(tzinfo=None)
                        if doc_date >= since:
                            filtered.append(doc)
                        else:
                            rejected_docs.append({
                                "id": doc["id"],
                                "title": doc["title"],
                                "source": doc.get("source", ""),
                                "url": doc.get("url", ""),
                                "drop_stage": "date_filter",
                                "similarity_score": None,
                                "reason": f"Published {doc['date']} before cutoff {since.isoformat()}",
                            })
                    except Exception:
                        filtered.append(doc)
                logger.info(f"Incremental filter: {len(raw_docs)} -> {len(filtered)} docs since {since}")
                raw_docs = filtered
            except ImportError:
                logger.warning("python-dateutil not installed, skipping incremental date filtering")

        # Content-Hash Deduplication for recurring watches
        if state.deduplicate and raw_docs:
            seen_hashes = await _get_seen_hashes(
                state.section_slug,
                state.watch_topic,
                [d["content_hash"] for d in raw_docs],
            )
            if seen_hashes:
                unique_docs = []
                for doc in raw_docs:
                    if doc["content_hash"] in seen_hashes:
                        dedup_skipped += 1
                        rejected_docs.append({
                            "id": doc["id"],
                            "title": doc["title"],
                            "source": doc.get("source", ""),
                            "url": doc.get("url", ""),
                            "drop_stage": "dedup",
                            "similarity_score": None,
                            "reason": "Previously delivered in an earlier watch run (content hash match)",
                        })
                    else:
                        unique_docs.append(doc)
                raw_docs = unique_docs

        if state.dry_run and len(raw_docs) > 5:
            raw_docs = raw_docs[:5]

        return {
            "raw_docs": state.raw_docs + raw_docs,
            "rejected_docs": rejected_docs,
            "source_snapshots": source_snapshots,
            "dedup_skipped_count": dedup_skipped,
            "warnings": warnings,
        }


async def classify(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    with NodeTimer("classify"):
        classified_docs: list[dict] = []
        rejected_docs: list[dict] = list(state.rejected_docs)
        warnings: list[str] = list(state.warnings)
        embedding_filter_skipped = state.embedding_filter_skipped

        if not state.raw_docs:
            return {
                "classified_docs": [],
                "rejected_docs": rejected_docs,
                "warnings": warnings,
            }

        threshold = (
            state.calibrated_threshold
            if state.dry_run
            else await _calibrate_threshold(state.section_slug, state.watch_topic, state.calibrated_threshold or 0.5)
        )
        pre_filtered_with_sim: list[tuple[Optional[float], dict]] = []

        try:
            topic_embs = await get_embeddings([state.watch_topic])
            texts_to_embed = [d["title"] + "\n" + d["raw_text"][:500] for d in state.raw_docs]
            doc_embs = await get_embeddings(texts_to_embed)

            if not topic_embs or not doc_embs:
                raise EmbeddingUnavailableError("Empty embedding response")

            topic_emb = topic_embs[0]
            scored = []
            for doc, emb in zip(state.raw_docs, doc_embs):
                sim = cosine_similarity(topic_emb, emb)
                if sim > threshold:
                    scored.append((sim, doc))
                else:
                    rejected_docs.append({
                        "id": doc["id"],
                        "title": doc["title"],
                        "source": doc.get("source", ""),
                        "url": doc.get("url", ""),
                        "drop_stage": "embedding_threshold",
                        "similarity_score": round(float(sim), 4),
                        "reason": f"Cosine similarity {sim:.3f} <= threshold {threshold:.2f}",
                    })

            scored.sort(key=lambda x: x[0], reverse=True)
            for sim, doc in scored[10:]:
                rejected_docs.append({
                    "id": doc["id"],
                    "title": doc["title"],
                    "source": doc.get("source", ""),
                    "url": doc.get("url", ""),
                    "drop_stage": "embedding_top_k",
                    "similarity_score": round(float(sim), 4),
                    "reason": "Outside top-10 candidate cap after embedding rank",
                })
            pre_filtered_with_sim = [(sim, doc) for sim, doc in scored[:10]]

        except EmbeddingUnavailableError as e:
            embedding_filter_skipped = True
            msg = f"Semantic pre-filter skipped ({e}); falling back to LLM classification on top 10 docs."
            logger.warning(msg)
            warnings.append(msg)
            pre_filtered_with_sim = [(None, doc) for doc in state.raw_docs[:10]]
            for doc in state.raw_docs[10:]:
                rejected_docs.append({
                    "id": doc["id"],
                    "title": doc["title"],
                    "source": doc.get("source", ""),
                    "url": doc.get("url", ""),
                    "drop_stage": "llm_fallback_cap",
                    "similarity_score": None,
                    "reason": "Outside top-10 cap when embeddings unavailable",
                })

        async def _classify_one(sim: Optional[float], doc: dict):
            prompt = (
                f"Watch Topic: {state.watch_topic}\n"
                f"Classification Rules: {section_config.classify_prompt}\n\n"
                f"Document Title: {doc['title']}\n"
                f"Document Text: {doc['raw_text'][:2000]}\n\n"
                'Return JSON with {"relevant": bool, "relevance_score": float, "reason": str, '
                '"entities": [{"name": str, "type": "company"|"regulator"|"statute"|"topic"}]}'
            )
            try:
                resp = await generate_text(
                    prompt,
                    system_instruction="You are a strict JSON classification engine. Output only JSON.",
                    provider_pref="groq",
                    json_mode=True,
                )
                parsed = _extract_json_object(resp)
                doc_info = dict(doc)
                if sim is not None:
                    doc_info["similarity_score"] = round(float(sim), 4)
                doc_info.update(parsed)
                return doc_info, None
            except Exception as e:
                logger.warning(f"Classify LLM error on doc {doc['id']}: {e}")
                return doc, str(e)

        results = await asyncio.gather(*[_classify_one(sim, doc) for sim, doc in pre_filtered_with_sim])
        entity_map: dict[str, dict] = {
            e["entity_key"]: e for e in state.extracted_entities if isinstance(e, dict) and e.get("entity_key")
        }

        for doc_info, err in results:
            if err:
                rejected_docs.append({
                    "id": doc_info["id"],
                    "title": doc_info["title"],
                    "source": doc_info.get("source", ""),
                    "url": doc_info.get("url", ""),
                    "drop_stage": "llm_error",
                    "similarity_score": doc_info.get("similarity_score"),
                    "reason": f"Classifier error: {err}",
                })
            elif doc_info.get("relevant"):
                classified_docs.append(doc_info)
                # Combine LLM-extracted entities with deterministic fallback extraction
                llm_ents = doc_info.get("entities") or []
                for ent in llm_ents:
                    if isinstance(ent, dict) and ent.get("name"):
                        key = normalize_entity_key(str(ent["name"]))
                        if key:
                            entity_map[key] = {
                                "name": str(ent["name"]).strip(),
                                "type": str(ent.get("type", "topic")).strip().lower(),
                                "entity_key": key,
                                "source_url": doc_info.get("url", ""),
                            }
                for ent in extract_heuristic_entities(doc_info.get("raw_text", ""), doc_info.get("title", "")):
                    if ent["entity_key"] not in entity_map:
                        ent["source_url"] = doc_info.get("url", "")
                        entity_map[ent["entity_key"]] = ent
            else:
                rejected_docs.append({
                    "id": doc_info["id"],
                    "title": doc_info["title"],
                    "source": doc_info.get("source", ""),
                    "url": doc_info.get("url", ""),
                    "drop_stage": "llm_classify",
                    "similarity_score": doc_info.get("similarity_score"),
                    "reason": doc_info.get("reason", "Marked not relevant by classifier"),
                })

        logger.info(
            f"Classify: {len(state.raw_docs)} raw -> {len(pre_filtered_with_sim)} candidates -> {len(classified_docs)} relevant"
        )

        return {
            "classified_docs": state.classified_docs + classified_docs,
            "rejected_docs": rejected_docs,
            "embedding_filter_skipped": embedding_filter_skipped,
            "calibrated_threshold": threshold,
            "extracted_entities": list(entity_map.values()),
            "warnings": warnings,
        }


async def summarize(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    with NodeTimer("summarize"):
        docs_to_summarize = state.classified_docs[:5]
        rejected_docs = list(state.rejected_docs)

        for doc in state.classified_docs[5:]:
            rejected_docs.append({
                "id": doc["id"],
                "title": doc["title"],
                "source": doc.get("source", ""),
                "url": doc.get("url", ""),
                "drop_stage": "summary_top_k",
                "similarity_score": doc.get("similarity_score"),
                "reason": "Outside top-5 summary cap",
            })

        async def _summarize_one(doc: dict):
            prompt = (
                f"Document Title: {doc['title']}\n"
                f"Document URL: {doc['url']}\n"
                f"Document Text: {doc['raw_text'][:4000]}\n\n"
                f"Style: {section_config.summary_style}\n\n"
                "Rule: Every factual claim must be traceable to a verbatim quote copied exactly from Document Text. Include the source URL.\n"
                'Output JSON: {"summary": "...", "claims": [{"claim": "...", "exact_quote": "..."}]}'
            )
            try:
                resp = await generate_text(prompt, system_instruction="You are a meticulous summarizer.")
                summary_text = resp
                claims: list[dict] = []
                try:
                    parsed = _extract_json_object(resp)
                    if isinstance(parsed.get("summary"), str) and parsed["summary"].strip():
                        summary_text = parsed["summary"].strip()
                    if isinstance(parsed.get("claims"), list):
                        claims = [c for c in parsed["claims"] if isinstance(c, dict)]
                except ValueError:
                    # Plain prose response (compatible with fallback/mocked generators)
                    summary_text = resp

                return {
                    "id": doc["id"],
                    "title": doc["title"],
                    "source": doc.get("source", ""),
                    "url": doc["url"],
                    "summary": summary_text,
                    "claims": claims,
                }
            except Exception as e:
                logger.warning(f"Summarize LLM error on doc {doc['id']}: {e}")
                return None

        results = await asyncio.gather(*[_summarize_one(d) for d in docs_to_summarize])
        summaries = [r for r in results if r is not None]
        return {"summaries": state.summaries + summaries, "rejected_docs": rejected_docs}


async def impact_analyst(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    with NodeTimer("impact_analyst"):
        async def _impact_one(s: dict):
            prompt = (
                f"Watch Topic: {state.watch_topic}\n"
                f"Document Title: {s['title']}\n"
                f"Summary: {s['summary']}\n\n"
                "Produce a one-paragraph 'why this matters to you' impact note tailored to the watch topic."
            )
            try:
                impact_note = await generate_text(prompt, system_instruction="You are an impact analyst.")
                return {
                    "id": s["id"],
                    "title": s["title"],
                    "source": s.get("source", ""),
                    "summary": s["summary"],
                    "claims": s.get("claims", []),
                    "impact_note": impact_note,
                    "source_url": s["url"],
                }
            except Exception as e:
                logger.warning(f"Impact LLM error on summary {s['id']}: {e}")
                return None

        results = await asyncio.gather(*[_impact_one(s) for s in state.summaries])
        digest_draft = [r for r in results if r is not None]
        return {"digest_draft": digest_draft}


async def verify_citations(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    """Deterministically verify every claim quote in digest_draft against the ingested source snapshot."""
    with NodeTimer("verify_citations"):
        if not state.digest_draft:
            return {"digest_draft": []}

        raw_by_id: dict[str, str] = {}
        for doc in state.raw_docs:
            raw_by_id[str(doc.get("id", ""))] = str(doc.get("raw_text", ""))
        for doc_id, snap in state.source_snapshots.items():
            if doc_id not in raw_by_id and isinstance(snap, dict):
                raw_by_id[doc_id] = str(snap.get("raw_text", ""))

        verified_items: list[dict] = []
        snapshots = dict(state.source_snapshots)

        for item in state.digest_draft:
            doc_id = str(item.get("id", ""))
            raw_text = raw_by_id.get(doc_id, "")
            verified_item = verify_draft_item(item, raw_text)
            verified_items.append(verified_item)

            if doc_id and doc_id not in snapshots:
                snapshots[doc_id] = {
                    "id": doc_id,
                    "title": item.get("title", ""),
                    "source": item.get("source", ""),
                    "url": item.get("source_url", ""),
                    "raw_text": raw_text[:4500],
                }

        return {"digest_draft": verified_items, "source_snapshots": snapshots}


async def synthesize(state: DispatchState, section_config: SectionConfig) -> dict[str, Any]:
    with NodeTimer("synthesize"):
        if not state.digest_draft:
            return {"synthesis": "No relevant documents found to synthesize."}

        compilation = ""
        for idx, item in enumerate(state.digest_draft):
            compilation += f"\n--- Item {idx + 1}: {item.get('title', '')} ---\nSummary: {item['summary']}\nImpact: {item['impact_note']}\n"

        prompt = (
            f"Watch Topic: {state.watch_topic}\n\n"
            f"Here are the summaries and impact notes of the documents found:\n{compilation}\n\n"
            "Write a 1-2 paragraph executive summary that directly answers the watch topic. "
            "Synthesize the key themes, overall direction, and overarching impact across all documents. "
            "Do not list the documents individually; provide a holistic conclusion."
        )

        try:
            synthesis = await generate_text(prompt, system_instruction="You are a senior intelligence analyst.")
        except Exception as e:
            logger.warning(f"Synthesize LLM error: {e}")
            synthesis = "Failed to generate synthesis."

        return {"synthesis": synthesis}


async def hitl_review(
    state: DispatchState,
    section_config: SectionConfig,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    """Pause the graph execution to allow for human review of the digest."""
    review_result = interrupt(
        value={
            "status": "awaiting_review",
            "region": state.region,
            "section_slug": state.section_slug,
            "watch_topic": state.watch_topic,
        }
    )

    action = (review_result or {}).get("action", "approve")
    edited_draft = (
        [] if action == "reject" else (review_result or {}).get("digest_draft", state.digest_draft)
    )
    edited_synthesis = (
        "REJECTED" if action == "reject" else (review_result or {}).get("synthesis", state.synthesis)
    )

    if not state.dry_run:
        configurable = (config or {}).get("configurable", {})
        run_id = configurable.get("thread_id") or f"{state.section_slug}:{uuid.uuid4()}"
        try:
            async with get_async_session() as db:
                db.add(
                    HitlEditLog(
                        run_id=run_id,
                        section_slug=state.section_slug,
                        watch_topic=state.watch_topic,
                        action=action,
                        original_synthesis=state.synthesis,
                        edited_synthesis=edited_synthesis,
                        original_draft=state.digest_draft,
                        edited_draft=edited_draft,
                    )
                )
                await db.commit()
        except Exception as e:
            logger.debug(f"HitlEditLog persistence skipped: {e}")

    if action == "reject":
        return {
            "approval_status": "rejected",
            "digest_draft": [],
            "synthesis": "REJECTED",
        }

    status = "edited" if action == "edit" else "approved"
    return {
        "approval_status": status,
        "digest_draft": edited_draft,
        "synthesis": edited_synthesis,
    }


async def deliver(
    state: DispatchState,
    section_config: SectionConfig,
    config: RunnableConfig | None = None,
) -> dict[str, Any]:
    with NodeTimer("deliver"):
        now = datetime.now(timezone.utc)

        if state.dry_run:
            logger.info(f"Dry run complete for {state.watch_topic}; skipping DB persistence & delivery.")
            return {"delivered_at": now, "approval_status": state.approval_status}

        if state.approval_status == "rejected" or state.synthesis == "REJECTED" or not state.digest_draft:
            logger.info(f"Digest for {state.watch_topic} was rejected or empty. Skipping delivery.")
            return {"delivered_at": now}

        configurable = (config or {}).get("configurable", {})
        thread_id = configurable.get("thread_id") or f"{state.section_slug}:{uuid.uuid4()}"
        region = (state.region or section_config.region or "US").upper()
        approval_status = (
            "approved"
            if not state.require_review and state.approval_status == "pending"
            else state.approval_status
        )

        # Subset source_snapshots to docs present in draft or top raw docs to keep JSONB concise
        draft_ids = {str(item.get("id", "")) for item in state.digest_draft}
        persisted_snapshots = {
            k: v for k, v in state.source_snapshots.items() if k in draft_ids
        } or dict(list(state.source_snapshots.items())[:10])

        digest_id = uuid.uuid4()
        delivery_channels: Optional[Dict[str, Any]] = None

        async with get_async_session() as db:
            try:
                digest = Digest(
                    id=digest_id,
                    region=region,
                    section_slug=state.section_slug,
                    thread_id=thread_id,
                    watch_topic=state.watch_topic,
                    synthesis=state.synthesis,
                    digest_draft=state.digest_draft,
                    rejected_docs=state.rejected_docs,
                    source_snapshots=persisted_snapshots,
                    approval_status=approval_status,
                    created_at=now,
                    delivered_at=now,
                )
                db.add(digest)

                for ent in state.extracted_entities:
                    if isinstance(ent, dict) and ent.get("name") and ent.get("entity_key"):
                        db.add(
                            EntityMention(
                                digest_id=digest_id,
                                region=region,
                                section_slug=state.section_slug,
                                watch_topic=state.watch_topic,
                                entity_name=ent["name"],
                                entity_type=ent.get("type", "topic"),
                                entity_key=ent["entity_key"],
                                source_url=ent.get("source_url", ""),
                                mentioned_at=now,
                            )
                        )

                if state.deduplicate:
                    seen_set: set[str] = set()
                    for doc in state.raw_docs:
                        chash = doc.get("content_hash")
                        if chash and chash not in seen_set:
                            seen_set.add(chash)
                            db.add(
                                SeenDocument(
                                    section_slug=state.section_slug,
                                    watch_topic=state.watch_topic,
                                    content_hash=chash,
                                    doc_id=str(doc.get("id", "")),
                                    source_url=str(doc.get("url", "")),
                                    first_seen_at=now,
                                )
                            )

                if hasattr(db, "execute"):
                    sched_res = await db.execute(
                        select(ScheduledRun.delivery_channels)
                        .where(
                            ScheduledRun.section_slug == state.section_slug,
                            ScheduledRun.watch_topic == state.watch_topic,
                            ScheduledRun.is_active == True,  # noqa: E712
                        )
                        .limit(1)
                    )
                    row = sched_res.first()
                    if row and isinstance(row[0], dict):
                        delivery_channels = row[0]

                await db.commit()
            except Exception as e:
                logger.error(f"Failed to persist digest: {e}")
                await db.rollback()
                raise

        if delivery_channels and any(delivery_channels.get(k) for k in ("slack_webhook", "webhook_url")):
            receipts = await deliver_multi_channel(
                digest_id=str(digest_id),
                region=region,
                section_slug=state.section_slug,
                watch_topic=state.watch_topic,
                synthesis=state.synthesis or "",
                items=state.digest_draft,
                delivery_channels=delivery_channels,
            )
        else:
            ok = await send_digest_email_async(state.watch_topic, state.synthesis or "", state.digest_draft)
            receipts = [
                {
                    "channel": "email",
                    "target": "default",
                    "status": "sent" if ok else "skipped",
                    "detail": "Email sent" if ok else "SMTP unconfigured or skipped",
                }
            ]

        try:
            async with get_async_session() as db:
                if hasattr(db, "add"):
                    for r in receipts:
                        db.add(
                            DeliveryReceipt(
                                digest_id=digest_id,
                                channel=r["channel"],
                                target=r["target"],
                                status=r["status"],
                                detail=r.get("detail"),
                            )
                        )
                    await db.commit()
        except Exception as e:
            logger.debug(f"DeliveryReceipt persistence skipped: {e}")

        return {"delivered_at": now, "approval_status": approval_status}
