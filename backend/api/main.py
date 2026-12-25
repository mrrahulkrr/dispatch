import asyncio
import os
import sys
from contextlib import asynccontextmanager

from dotenv import load_dotenv

load_dotenv(".env.local")

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool
from sqlalchemy import text

from backend.api import state
from backend.api.routes import agents, digests, feedback, runs, sections, telemetry, watches
from backend.db.session import get_async_session, init_db, normalize_db_url
from backend.graph.graph import build_graph
import backend.scheduler as scheduler_mod
from backend.scheduler import init_scheduler, sync_scheduler_jobs

# Import sections configs
from backend.sections.canada_policy_radar.config import canada_policy_radar_config
from backend.sections.eu_policy_radar.config import eu_policy_radar_config
from backend.sections.india_markets_radar.config import india_markets_radar_config
from backend.sections.markets_radar.config import markets_radar_config
from backend.sections.policy_radar.config import policy_radar_config
from backend.sections.research_radar.config import research_radar_config

from backend.sections.statements_radar.config import statements_radar_config
from backend.sections.uk_markets_radar.config import uk_markets_radar_config
from backend.sections.uk_policy_radar.config import uk_policy_radar_config

ALL_CONFIGS = [
    policy_radar_config,
    research_radar_config,
    markets_radar_config,
    statements_radar_config,
    uk_policy_radar_config,
    uk_markets_radar_config,
    canada_policy_radar_config,
    eu_policy_radar_config,
    india_markets_radar_config,
]
state.register_configs(ALL_CONFIGS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not os.getenv("DATABASE_URL"):
        print("ERROR: DATABASE_URL is missing. Check your .env.local file.", file=sys.stderr)
        sys.exit(1)

    has_llm = any([os.getenv("GEMINI_API_KEY"), os.getenv("GROQ_API_KEY"), os.getenv("OPENROUTER_API_KEY")])
    if not has_llm:
        print("ERROR: No LLM API Key provided.", file=sys.stderr)
        sys.exit(1)

    init_db()
    raw_pg_url = normalize_db_url(os.getenv("DATABASE_URL"), sqlalchemy_driver=False)

    pool = AsyncConnectionPool(conninfo=raw_pg_url, max_size=20, open=False, kwargs={"autocommit": True})
    await pool.open()

    state.checkpointer = AsyncPostgresSaver(pool)
    await state.checkpointer.setup()

    for conf in ALL_CONFIGS:
        state.graphs[conf.slug] = build_graph(conf, checkpointer=state.checkpointer)

    await agents.seed_and_load_agents()

    sched = init_scheduler(raw_pg_url)
    sched.start()
    await sync_scheduler_jobs()

    yield

    if scheduler_mod.scheduler and scheduler_mod.scheduler.running:
        scheduler_mod.scheduler.shutdown(wait=False)
    await pool.close()


app = FastAPI(title="Dispatch Intelligence API", lifespan=lifespan)

raw_origins = os.getenv(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    """Verify PostgreSQL connectivity, scheduler state, and configured LLM providers."""
    db_ok = False
    try:
        async with get_async_session() as db:
            await db.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "scheduler": (
            "running"
            if (scheduler_mod.scheduler and scheduler_mod.scheduler.running)
            else "stopped"
        ),
        "providers": {
            "gemini": bool(os.getenv("GEMINI_API_KEY")),
            "groq": bool(os.getenv("GROQ_API_KEY")),
            "openrouter": bool(os.getenv("OPENROUTER_API_KEY")),
        },
        "email_configured": bool(
            (os.getenv("RESEND_API_KEY") and os.getenv("TARGET_EMAIL"))
            or all(os.getenv(k) for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASS", "TARGET_EMAIL"))
        ),
        "sections_loaded": len(state.graphs),
    }


app.include_router(feedback.router)
app.include_router(telemetry.router)
app.include_router(agents.router)
app.include_router(sections.router)
app.include_router(watches.router)
app.include_router(digests.router)
app.include_router(runs.router)
