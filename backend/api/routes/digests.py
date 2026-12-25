from typing import Optional
from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from backend.api.state import REGIONS, CONFIGS
from backend.db.session import get_async_session
from backend.db.models import Digest

router = APIRouter()


@router.get("/regions/{region}/sections/{slug}/digests")
async def list_region_digests(region: str, slug: str):
    """List digests for an agent in a specific region."""
    region_upper = region.upper()
    if region_upper not in REGIONS or slug not in CONFIGS.get(region_upper, {}):
        raise HTTPException(status_code=404, detail="Region or section not found")

    async with get_async_session() as db:
        stmt = (
            select(Digest)
            .where(Digest.section_slug == slug)
            .order_by(Digest.delivered_at.desc())
        )
        result = await db.execute(stmt)
        digests = result.scalars().all()
        return _format_digests(digests)


@router.get("/sections/{slug}/digests")
async def list_digests(slug: str):
    """Legacy endpoint for listing digests for a specific section."""
    async with get_async_session() as db:
        stmt = (
            select(Digest)
            .where(Digest.section_slug == slug)
            .order_by(Digest.delivered_at.desc())
        )
        result = await db.execute(stmt)
        digests = result.scalars().all()
        return _format_digests(digests)


@router.get("/digests")
async def get_all_digests(region: Optional[str] = None):
    """Get all digests, optionally filtered by region."""
    async with get_async_session() as db:
        stmt = select(Digest).order_by(Digest.delivered_at.desc())
        if region:
            stmt = stmt.where(Digest.region == region.upper())
        result = await db.execute(stmt)
        digests = result.scalars().all()
        return _format_digests(digests)


def _format_digests(digests):
    return [
        {
            "id": str(d.id),
            "region": getattr(d, "region", "US"),
            "thread_id": d.thread_id,
            "watch_topic": d.watch_topic,
            "section_slug": d.section_slug,
            "synthesis": d.synthesis,
            "digest_draft": d.digest_draft,
            "rejected_docs": getattr(d, "rejected_docs", []) or [],
            "source_snapshots": getattr(d, "source_snapshots", {}) or {},
            "approval_status": getattr(d, "approval_status", "approved"),
            "created_at": d.created_at.isoformat() if d.created_at else (d.delivered_at.isoformat() if d.delivered_at else None),
            "delivered_at": d.delivered_at.isoformat() if d.delivered_at else None,
        }
        for d in digests
    ]
