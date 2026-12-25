import json
import os
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from backend.api import state as api_state
from backend.db.models import Digest, DigestFeedback, HitlEditLog
from backend.db.session import get_async_session
from backend.evals.run_evals import golden_set_rel_path

router = APIRouter()

EVALS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "evals"))


class FeedbackRequest(BaseModel):
    item_index: Optional[int] = None
    doc_id: str
    title: str = ""
    source_url: str = ""
    watch_topic: str = ""
    section_slug: str = ""
    rating: Literal["useful", "not_relevant", "recovered_false_negative"]
    doc_snippet: str = ""
    similarity_score: Optional[float] = None


class RecoverDocRequest(BaseModel):
    doc_id: str
    title: str = ""
    source_url: str = ""
    watch_topic: str = ""
    section_slug: str = ""
    doc_snippet: str = ""
    similarity_score: Optional[float] = None


@router.post("/digests/{digest_id}/feedback")
async def submit_digest_feedback(digest_id: str, req: FeedbackRequest):
    """Record explicit analyst feedback on a digest item to calibrate similarity thresholds."""
    try:
        digest_uuid = uuid.UUID(digest_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid digest ID")

    async with get_async_session() as db:
        res = await db.execute(select(Digest).where(Digest.id == digest_uuid))
        digest = res.scalar_one_or_none()
        if not digest:
            raise HTTPException(status_code=404, detail="Digest not found")

        row = DigestFeedback(
            digest_id=digest_uuid,
            item_index=req.item_index,
            doc_id=req.doc_id,
            title=req.title,
            source_url=req.source_url,
            watch_topic=req.watch_topic or digest.watch_topic,
            section_slug=req.section_slug or digest.section_slug,
            rating=req.rating,
            doc_snippet=req.doc_snippet[:1500],
            similarity_score=req.similarity_score,
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return {"id": str(row.id), "rating": row.rating, "status": "recorded"}


@router.post("/digests/{digest_id}/recover")
async def recover_rejected_doc(digest_id: str, req: RecoverDocRequest):
    """Mark a filtered-out document as a false negative so future runs lower threshold for similar docs."""
    digest_uuid: Optional[uuid.UUID] = None
    watch_topic = req.watch_topic
    section_slug = req.section_slug

    if digest_id and digest_id != "live":
        try:
            digest_uuid = uuid.UUID(digest_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid digest ID")

    async with get_async_session() as db:
        if digest_uuid is not None:
            res = await db.execute(select(Digest).where(Digest.id == digest_uuid))
            digest = res.scalar_one_or_none()
            if digest:
                watch_topic = watch_topic or digest.watch_topic
                section_slug = section_slug or digest.section_slug

        row = DigestFeedback(
            digest_id=digest_uuid,
            item_index=None,
            doc_id=req.doc_id,
            title=req.title,
            source_url=req.source_url,
            watch_topic=watch_topic or "general",
            section_slug=section_slug or "policy-radar",
            rating="recovered_false_negative",
            doc_snippet=req.doc_snippet[:1500],
            similarity_score=req.similarity_score,
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return {"id": str(row.id), "rating": row.rating, "status": "recovered"}


@router.get("/feedback")
async def list_feedback(section_slug: Optional[str] = None, rating: Optional[str] = None, limit: int = 50):
    async with get_async_session() as db:
        stmt = select(DigestFeedback).order_by(DigestFeedback.created_at.desc()).limit(min(limit, 200))
        if section_slug:
            stmt = stmt.where(DigestFeedback.section_slug == section_slug)
        if rating:
            stmt = stmt.where(DigestFeedback.rating == rating)
        res = await db.execute(stmt)
        rows = res.scalars().all()
        return [
            {
                "id": str(r.id),
                "digest_id": str(r.digest_id) if r.digest_id else None,
                "item_index": r.item_index,
                "doc_id": r.doc_id,
                "title": r.title,
                "source_url": r.source_url,
                "watch_topic": r.watch_topic,
                "section_slug": r.section_slug,
                "rating": r.rating,
                "similarity_score": r.similarity_score,
                "promoted_to_golden": r.promoted_to_golden,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]


def _load_golden_eval_summaries() -> list[dict]:
    summaries = []
    for conf in api_state.ALL_CONFIGS:
        slug = conf.slug
        result_file = os.path.join(EVALS_DIR, f"eval_results_{slug}.json")
        eval_data = None
        if os.path.exists(result_file):
            try:
                with open(result_file, "r", encoding="utf-8") as f:
                    eval_data = json.load(f)
            except Exception:
                eval_data = None

        gs_rel = golden_set_rel_path(slug)
        gs_path = os.path.join(EVALS_DIR, gs_rel)
        golden_docs = 0
        if os.path.exists(gs_path):
            try:
                with open(gs_path, "r", encoding="utf-8") as f:
                    ds = json.load(f)
                    if isinstance(ds, dict):
                        golden_docs = len(ds.get("documents", []))
                    elif isinstance(ds, list):
                        golden_docs = len(ds)
            except Exception:
                pass

        summaries.append({
            "slug": slug,
            "name": conf.name,
            "region": conf.region,
            "golden_docs_count": golden_docs,
            "precision": eval_data.get("precision") if isinstance(eval_data, dict) else None,
            "recall": eval_data.get("recall") if isinstance(eval_data, dict) else None,
            "f1": eval_data.get("f1") if isinstance(eval_data, dict) else None,
            "evaluated": isinstance(eval_data, dict) and "f1" in eval_data,
        })
    return summaries


@router.get("/evals/metrics")
async def get_eval_metrics():
    """Return golden-set evaluation benchmarks combined with live production feedback & HITL edit metrics."""
    async with get_async_session() as db:
        fb_res = await db.execute(select(DigestFeedback).order_by(DigestFeedback.created_at.desc()).limit(500))
        fb_rows = fb_res.scalars().all()

        hitl_res = await db.execute(select(HitlEditLog).order_by(HitlEditLog.created_at.desc()).limit(200))
        hitl_rows = hitl_res.scalars().all()

    useful = sum(1 for r in fb_rows if r.rating == "useful")
    not_rel = sum(1 for r in fb_rows if r.rating == "not_relevant")
    recovered = sum(1 for r in fb_rows if r.rating == "recovered_false_negative")

    live_precision = round(useful / (useful + not_rel), 4) if (useful + not_rel) > 0 else None
    live_recall = round(useful / (useful + recovered), 4) if (useful + recovered) > 0 else None
    live_f1 = (
        round(2 * live_precision * live_recall / (live_precision + live_recall), 4)
        if live_precision and live_recall and (live_precision + live_recall) > 0
        else None
    )

    hitl_counts = {
        "approve": sum(1 for h in hitl_rows if h.action == "approve"),
        "edit": sum(1 for h in hitl_rows if h.action == "edit"),
        "reject": sum(1 for h in hitl_rows if h.action == "reject"),
    }

    recent_feedback = [
        {
            "id": str(r.id),
            "doc_id": r.doc_id,
            "title": r.title,
            "section_slug": r.section_slug,
            "watch_topic": r.watch_topic,
            "rating": r.rating,
            "similarity_score": r.similarity_score,
            "promoted_to_golden": r.promoted_to_golden,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in fb_rows[:30]
    ]

    return {
        "live_feedback": {
            "total": len(fb_rows),
            "useful": useful,
            "not_relevant": not_rel,
            "recovered_false_negative": recovered,
            "precision": live_precision,
            "recall_proxy": live_recall,
            "f1": live_f1,
        },
        "hitl_edits": hitl_counts,
        "sections": _load_golden_eval_summaries(),
        "recent_feedback": recent_feedback,
    }


@router.post("/evals/promote/{feedback_id}")
async def promote_feedback_to_golden(feedback_id: str):
    """Promote a user feedback record into the section's golden evaluation JSON dataset."""
    try:
        fb_uuid = uuid.UUID(feedback_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid feedback ID")

    async with get_async_session() as db:
        res = await db.execute(select(DigestFeedback).where(DigestFeedback.id == fb_uuid))
        fb = res.scalar_one_or_none()
        if not fb:
            raise HTTPException(status_code=404, detail="Feedback record not found")

        slug = fb.section_slug
        gs_rel = golden_set_rel_path(slug)
        gs_path = os.path.join(EVALS_DIR, gs_rel)
        os.makedirs(os.path.dirname(gs_path), exist_ok=True)

        ds = {"watch_topic": fb.watch_topic, "documents": []}
        if os.path.exists(gs_path):
            try:
                with open(gs_path, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, dict):
                        ds = loaded
            except Exception:
                pass

        docs = ds.setdefault("documents", [])
        expected = fb.rating in ("useful", "recovered_false_negative")
        if not any(d.get("id") == fb.doc_id for d in docs):
            docs.append({
                "id": fb.doc_id,
                "title": fb.title or fb.doc_id,
                "source": "promoted_feedback",
                "url": fb.source_url,
                "raw_text": fb.doc_snippet or fb.title or fb.doc_id,
                "expected_relevant": expected,
            })

        with open(gs_path, "w", encoding="utf-8") as f:
            json.dump(ds, f, indent=2)

        fb.promoted_to_golden = True
        await db.commit()

        return {"status": "promoted", "golden_file": gs_rel, "total_docs": len(docs)}
