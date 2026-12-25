import asyncio
import uuid
from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from backend.api import state as api_state
from backend.db.models import ScheduledRun, default_delivery_channels
from backend.db.session import get_async_session
from backend.scheduler import execute_scheduled_run, register_watch_job, scheduler

router = APIRouter()


class WatchRequest(BaseModel):
    region: str
    section_slug: str
    watch_topic: str
    schedule_interval: str  # "Twice Daily", "Daily", "Weekly"
    delivery_channels: Optional[Dict[str, Any]] = None


@router.get("/watches")
async def list_watches():
    async with get_async_session() as db:
        result = await db.execute(select(ScheduledRun).order_by(ScheduledRun.created_at.desc()))
        runs = result.scalars().all()
        return [
            {
                "id": str(r.id),
                "region": r.region,
                "section_slug": r.section_slug,
                "watch_topic": r.watch_topic,
                "schedule_interval": r.schedule_interval,
                "is_active": r.is_active,
                "delivery_channels": getattr(r, "delivery_channels", None) or default_delivery_channels(),
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "last_run_at": r.last_run_at.isoformat() if r.last_run_at else None,
                "last_status": r.last_status,
                "last_error": r.last_error,
            }
            for r in runs
        ]


@router.post("/watches")
async def create_watch(req: WatchRequest):
    region_upper = req.region.upper()
    if region_upper not in api_state.REGIONS or req.section_slug not in api_state.CONFIGS.get(region_upper, {}):
        raise HTTPException(status_code=400, detail=f"Invalid region '{req.region}' or section '{req.section_slug}'")

    channels = req.delivery_channels or default_delivery_channels()

    async with get_async_session() as db:
        run = ScheduledRun(
            region=region_upper,
            section_slug=req.section_slug,
            watch_topic=req.watch_topic.strip(),
            schedule_interval=req.schedule_interval,
            delivery_channels=channels,
        )
        db.add(run)
        await db.commit()
        await db.refresh(run)

        register_watch_job(run)
        return {"id": str(run.id), "status": "created"}


@router.delete("/watches/{watch_id}")
async def delete_watch(watch_id: str):
    try:
        watch_uuid = uuid.UUID(watch_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid watch ID")

    async with get_async_session() as db:
        result = await db.execute(select(ScheduledRun).where(ScheduledRun.id == watch_uuid))
        run = result.scalar_one_or_none()
        if not run:
            raise HTTPException(status_code=404, detail="Watch not found")

        if scheduler and scheduler.get_job(watch_id):
            scheduler.remove_job(watch_id)

        await db.delete(run)
        await db.commit()
        return {"status": "deleted"}


@router.post("/watches/{watch_id}/toggle")
async def toggle_watch(watch_id: str):
    try:
        watch_uuid = uuid.UUID(watch_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid watch ID")

    async with get_async_session() as db:
        result = await db.execute(select(ScheduledRun).where(ScheduledRun.id == watch_uuid))
        run = result.scalar_one_or_none()
        if not run:
            raise HTTPException(status_code=404, detail="Watch not found")

        run.is_active = not run.is_active
        await db.commit()

        if scheduler:
            if not scheduler.get_job(watch_id):
                register_watch_job(run)
            elif run.is_active:
                scheduler.resume_job(watch_id)
            else:
                scheduler.pause_job(watch_id)

        return {"status": "toggled", "is_active": run.is_active}


@router.post("/watches/{watch_id}/run")
async def trigger_watch_now(watch_id: str):
    """Trigger an immediate non-blocking run for an existing watch."""
    try:
        watch_uuid = uuid.UUID(watch_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid watch ID")

    async with get_async_session() as db:
        result = await db.execute(select(ScheduledRun).where(ScheduledRun.id == watch_uuid))
        run = result.scalar_one_or_none()
        if not run:
            raise HTTPException(status_code=404, detail="Watch not found")

    asyncio.create_task(execute_scheduled_run(watch_id))
    return {"status": "triggered", "watch_id": watch_id}
