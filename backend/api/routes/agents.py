import re
import uuid
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from backend.api import state as api_state
from backend.db.models import AgentConfigRecord
from backend.db.session import get_async_session
from backend.graph.graph import build_graph
from backend.llm.telemetry import TelemetryCollector, reset_telemetry_collector, set_telemetry_collector
from backend.mcp_client import MCPToolClient
from backend.sections.base import SectionConfig

router = APIRouter()


class CreateAgentRequest(BaseModel):
    slug: Optional[str] = None
    name: str
    region: str = "US"
    description: str
    mcp_tools: List[str] = Field(min_length=1)
    classify_prompt: str
    summary_style: str = "Executive brief with concise factual claims and actionable takeaways."
    default_topics: List[str] = Field(default_factory=list)


class DryRunAgentRequest(BaseModel):
    region: str = "US"
    name: str = "Preview Agent"
    mcp_tools: List[str] = Field(min_length=1)
    classify_prompt: str
    summary_style: str = "Executive brief with concise factual claims."
    watch_topic: str


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or f"custom-{uuid.uuid4().hex[:6]}"


def _record_to_section_config(rec: AgentConfigRecord) -> SectionConfig:
    return SectionConfig(
        slug=rec.slug,
        name=rec.name,
        description=rec.description,
        region=rec.region.upper(),
        mcp_tools=list(rec.mcp_tools or []),
        classify_prompt=rec.classify_prompt,
        summary_style=rec.summary_style,
        default_topics=list(rec.default_topics or []),
    )


async def seed_and_load_agents() -> None:
    """Seed built-in SectionConfigs into agent_configs and load all active custom agents into api_state."""
    async with get_async_session() as db:
        existing_res = await db.execute(select(AgentConfigRecord))
        existing_by_slug = {r.slug: r for r in existing_res.scalars().all()}

        # Upsert built-ins
        for conf in api_state.ALL_CONFIGS:
            if conf.slug not in existing_by_slug:
                db.add(
                    AgentConfigRecord(
                        slug=conf.slug,
                        name=conf.name,
                        region=conf.region.upper(),
                        description=conf.description,
                        mcp_tools=list(conf.mcp_tools),
                        classify_prompt=conf.classify_prompt,
                        summary_style=conf.summary_style,
                        default_topics=list(conf.default_topics),
                        is_active=True,
                        is_builtin=True,
                    )
                )
        await db.commit()

        # Reload custom active agents into api_state
        all_res = await db.execute(select(AgentConfigRecord).where(AgentConfigRecord.is_active == True))  # noqa: E712
        for rec in all_res.scalars().all():
            if rec.slug not in api_state.FLAT_CONFIGS:
                conf = _record_to_section_config(rec)
                api_state.ALL_CONFIGS.append(conf)
                api_state.CONFIGS[conf.region][conf.slug] = conf
                api_state.FLAT_CONFIGS[conf.slug] = conf
                api_state.graphs[conf.slug] = build_graph(conf, checkpointer=api_state.checkpointer)


@router.get("/agents/tools")
async def list_available_mcp_tools():
    """List available MCP tools via MCPToolClient discovery."""
    tools = await MCPToolClient().list_tools()
    # Filter to search tools primarily for studio selection, keeping metadata
    return tools


@router.get("/agents")
async def list_agents(region: Optional[str] = None):
    async with get_async_session() as db:
        stmt = select(AgentConfigRecord).order_by(AgentConfigRecord.is_builtin.desc(), AgentConfigRecord.created_at.desc())
        if region:
            stmt = stmt.where(AgentConfigRecord.region == region.upper())
        res = await db.execute(stmt)
        rows = res.scalars().all()

        if not rows:
            configs = api_state.ALL_CONFIGS
            if region:
                configs = [c for c in configs if c.region.upper() == region.upper()]
            return [
                {
                    "slug": c.slug,
                    "name": c.name,
                    "region": c.region,
                    "description": c.description,
                    "mcp_tools": c.mcp_tools,
                    "classify_prompt": c.classify_prompt,
                    "summary_style": c.summary_style,
                    "default_topics": c.default_topics,
                    "is_builtin": True,
                    "is_active": True,
                    "version": 1,
                }
                for c in configs
            ]

        return [
            {
                "id": str(r.id),
                "slug": r.slug,
                "name": r.name,
                "region": r.region,
                "description": r.description,
                "mcp_tools": r.mcp_tools,
                "classify_prompt": r.classify_prompt,
                "summary_style": r.summary_style,
                "default_topics": r.default_topics,
                "is_builtin": r.is_builtin,
                "is_active": r.is_active,
                "version": r.version,
            }
            for r in rows
        ]


@router.post("/agents")
async def create_custom_agent(req: CreateAgentRequest):
    """Create a dynamic intelligence agent and register its compiled LangGraph pipeline live."""
    region_upper = req.region.upper()
    if region_upper not in api_state.REGIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported region '{req.region}'")

    slug = _slugify(req.slug or req.name)
    if slug in api_state.FLAT_CONFIGS:
        raise HTTPException(status_code=409, detail=f"Agent slug '{slug}' already exists")

    rec = AgentConfigRecord(
        slug=slug,
        name=req.name.strip(),
        region=region_upper,
        description=req.description.strip(),
        mcp_tools=req.mcp_tools,
        classify_prompt=req.classify_prompt.strip(),
        summary_style=req.summary_style.strip(),
        default_topics=req.default_topics,
        is_active=True,
        is_builtin=False,
    )

    async with get_async_session() as db:
        db.add(rec)
        await db.commit()
        await db.refresh(rec)

    conf = _record_to_section_config(rec)
    api_state.ALL_CONFIGS.append(conf)
    api_state.CONFIGS[conf.region][conf.slug] = conf
    api_state.FLAT_CONFIGS[conf.slug] = conf
    api_state.graphs[conf.slug] = build_graph(conf, checkpointer=api_state.checkpointer)

    return {
        "id": str(rec.id),
        "slug": rec.slug,
        "region": rec.region,
        "status": "created",
    }


@router.post("/agents/dry-run")
async def dry_run_custom_agent(req: DryRunAgentRequest):
    """Execute an in-memory 5-document preview run for an agent prompt/toolset without saving to DB."""
    region_upper = req.region.upper()
    preview_slug = f"dryrun-{uuid.uuid4().hex[:8]}"
    conf = SectionConfig(
        slug=preview_slug,
        name=req.name,
        description="Watch Studio Dry-Run Preview",
        region=region_upper,
        mcp_tools=req.mcp_tools,
        classify_prompt=req.classify_prompt,
        summary_style=req.summary_style,
        default_topics=[req.watch_topic],
    )
    graph = build_graph(conf, checkpointer=None)

    collector = TelemetryCollector(
        run_id=preview_slug,
        section_slug=preview_slug,
        watch_topic=req.watch_topic,
    )
    token = set_telemetry_collector(collector)
    try:
        result = await graph.ainvoke(
            {
                "section_slug": preview_slug,
                "watch_topic": req.watch_topic,
                "region": region_upper,
                "require_review": False,
                "dry_run": True,
            }
        )
    finally:
        reset_telemetry_collector(token)

    return {
        "status": "dry_run_completed",
        "synthesis": result.get("synthesis", ""),
        "digest_draft": result.get("digest_draft", []),
        "rejected_docs": result.get("rejected_docs", []),
        "extracted_entities": result.get("extracted_entities", []),
        "warnings": result.get("warnings", []),
        "telemetry": collector.summary(),
    }
