import json
import os
from typing import Optional
from fastapi import APIRouter, HTTPException
from backend.api import state

router = APIRouter()


@router.get("/regions")
async def list_regions():
    """List all available regions with their agents."""
    result = []
    for region_code, region_meta in state.REGIONS.items():
        agents = []
        for slug, conf in state.CONFIGS.get(region_code, {}).items():
            agents.append({
                "slug": conf.slug,
                "name": conf.name,
                "description": conf.description,
                "default_topics": conf.default_topics,
            })
        result.append({
            "code": region_code,
            "name": region_meta["name"],
            "flag": region_meta["flag"],
            "agents": agents,
        })
    return result


@router.get("/regions/{region}/sections")
async def list_region_sections(region: str):
    """List agents for a specific region."""
    region = region.upper()
    if region not in state.REGIONS:
        raise HTTPException(status_code=404, detail=f"Region '{region}' not found")
    return [
        {
            "slug": c.slug,
            "name": c.name,
            "description": c.description,
            "default_topics": c.default_topics,
            "region": c.region,
        }
        for c in state.CONFIGS.get(region, {}).values()
    ]


@router.get("/regions/{region}/evals/{slug}")
async def get_region_evals(region: str, slug: str):
    """Get evaluation results for an agent in a specific region."""
    region = region.upper()
    if region not in state.REGIONS:
        raise HTTPException(status_code=404, detail=f"Region '{region}' not found")

    results_file = f"backend/evals/eval_results_{slug}.json"
    if os.path.exists(results_file):
        with open(results_file, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"error": "Evals not run yet for this section."}


@router.get("/sections")
async def list_sections(region: Optional[str] = None):
    """List all agents, optionally filtered by region."""
    configs = state.ALL_CONFIGS
    if region:
        region_upper = region.upper()
        if region_upper not in state.REGIONS:
            raise HTTPException(status_code=404, detail=f"Region '{region}' not found")
        configs = list(state.CONFIGS.get(region_upper, {}).values())

    return [
        {
            "slug": c.slug,
            "name": c.name,
            "description": c.description,
            "default_topics": c.default_topics,
            "region": c.region,
        }
        for c in configs
    ]


@router.get("/evals/{slug}")
async def get_evals(slug: str):
    results_file = f"backend/evals/eval_results_{slug}.json"
    if os.path.exists(results_file):
        with open(results_file, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"error": "Evals not run yet for this section."}
