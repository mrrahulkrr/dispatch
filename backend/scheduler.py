import logging
import uuid
from datetime import datetime, timezone

from apscheduler.jobstores.sqlalchemy import SQLAlchemyJobStore
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import select

from backend.api import state as api_state
from backend.db.models import ScheduledRun
from backend.db.session import get_async_session, get_engine
from backend.llm.telemetry import TelemetryCollector, reset_telemetry_collector, set_telemetry_collector

logger = logging.getLogger(__name__)

scheduler: AsyncIOScheduler | None = None


def init_scheduler(db_url: str) -> AsyncIOScheduler:
    global scheduler
    jobstores = {"default": SQLAlchemyJobStore(engine=get_engine(db_url))}
    scheduler = AsyncIOScheduler(jobstores=jobstores)
    return scheduler


def register_watch_job(run: ScheduledRun) -> None:
    """Register or replace an APScheduler cron/interval job for a ScheduledRun."""
    if scheduler is None:
        return
    run_id_str = str(run.id)
    interval = run.schedule_interval

    if interval == "Twice Daily":
        scheduler.add_job(
            execute_scheduled_run, "cron", hour="0,12", args=[run_id_str], id=run_id_str, replace_existing=True
        )
    elif interval == "Daily":
        scheduler.add_job(
            execute_scheduled_run, "cron", hour="8", args=[run_id_str], id=run_id_str, replace_existing=True
        )
    elif interval == "Weekly":
        scheduler.add_job(
            execute_scheduled_run, "cron", day_of_week="mon", hour="8", args=[run_id_str], id=run_id_str, replace_existing=True
        )
    else:
        scheduler.add_job(
            execute_scheduled_run, "interval", minutes=5, args=[run_id_str], id=run_id_str, replace_existing=True
        )

    if not run.is_active and scheduler.get_job(run_id_str):
        scheduler.pause_job(run_id_str)


async def sync_scheduler_jobs() -> None:
    """Ensure every ScheduledRun in Postgres has a matching APScheduler job on startup."""
    if scheduler is None:
        return
    async with get_async_session() as db:
        result = await db.execute(select(ScheduledRun))
        for run in result.scalars().all():
            if not scheduler.get_job(str(run.id)):
                register_watch_job(run)


async def execute_scheduled_run(run_id_str: str) -> None:
    """Execute a scheduled watch non-interactively (require_review=False)."""
    logger.info(f"Executing scheduled run: {run_id_str}")

    async with get_async_session() as db:
        try:
            run_uuid = uuid.UUID(str(run_id_str))
        except ValueError:
            logger.error(f"Invalid scheduled run UUID: {run_id_str}")
            return

        result = await db.execute(select(ScheduledRun).where(ScheduledRun.id == run_uuid))
        run = result.scalar_one_or_none()
        if not run or not run.is_active:
            logger.info(f"Scheduled run {run_id_str} is inactive or deleted. Skipping.")
            return

        graph = api_state.graphs.get(run.section_slug)
        if not graph:
            run.last_status = "failed"
            run.last_error = f"Graph for slug {run.section_slug} not found."
            await db.commit()
            logger.error(run.last_error)
            return

        thread_id = f"{run.section_slug}:sched:{uuid.uuid4()}"
        config = {"configurable": {"thread_id": thread_id}}

        state_input = {
            "section_slug": run.section_slug,
            "watch_topic": run.watch_topic,
            "region": run.region,
            "require_review": False,
            "deduplicate": True,
        }
        if run.last_run_at:
            state_input["since_timestamp"] = run.last_run_at

        collector = TelemetryCollector(
            run_id=thread_id,
            section_slug=run.section_slug,
            watch_topic=run.watch_topic,
        )
        token = set_telemetry_collector(collector)
        try:
            await graph.ainvoke(state_input, config)
            run.last_run_at = datetime.now(timezone.utc)
            run.last_status = "completed"
            run.last_error = None
            await db.commit()
            logger.info(f"Successfully completed scheduled run instance {thread_id}")
        except Exception as e:
            run.last_status = "failed"
            run.last_error = str(e)[:500]
            await db.commit()
            logger.error(f"Error executing graph for scheduled run {run_id_str}: {e}")
        finally:
            reset_telemetry_collector(token)
            await collector.flush_to_db()
