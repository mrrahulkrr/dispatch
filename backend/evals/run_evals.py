import argparse
import asyncio
import json
import os
import sys

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from dotenv import load_dotenv

load_dotenv(".env.local")

from backend.graph.nodes import classify
from backend.graph.state import DispatchState
from backend.sections.canada_policy_radar.config import canada_policy_radar_config
from backend.sections.eu_policy_radar.config import eu_policy_radar_config
from backend.sections.india_markets_radar.config import india_markets_radar_config
from backend.sections.markets_radar.config import markets_radar_config
from backend.sections.policy_radar.config import policy_radar_config
from backend.sections.research_radar.config import research_radar_config
from backend.sections.statements_radar.config import statements_radar_config
from backend.sections.uk_markets_radar.config import uk_markets_radar_config
from backend.sections.uk_policy_radar.config import uk_policy_radar_config

SECTION_REGISTRY = {
    "policy-radar": (policy_radar_config, "golden_sets/policy_radar.json"),
    "research-radar": (research_radar_config, "golden_sets/research_radar.json"),
    "markets-radar": (markets_radar_config, "golden_sets/markets_radar.json"),
    "statements-radar": (statements_radar_config, "golden_sets/statements_radar.json"),
    "uk-policy-radar": (uk_policy_radar_config, "golden_sets/uk_policy_radar.json"),
    "uk-markets-radar": (uk_markets_radar_config, "golden_sets/uk_markets_radar.json"),
    "canada-policy-radar": (canada_policy_radar_config, "golden_sets/canada_policy_radar.json"),
    "eu-policy-radar": (eu_policy_radar_config, "golden_sets/eu_policy_radar.json"),
    "india-markets-radar": (india_markets_radar_config, "golden_sets/india_markets_radar.json"),
}


def golden_set_rel_path(section_slug: str) -> str:
    """Return relative golden-dataset path under backend/evals/ for any section slug."""
    if section_slug in SECTION_REGISTRY:
        return SECTION_REGISTRY[section_slug][1]
    return os.path.join("golden_sets", f"{section_slug.replace('-', '_')}.json")


async def evaluate_section(section_slug: str) -> dict:
    if section_slug not in SECTION_REGISTRY:
        raise ValueError(f"Unsupported section: {section_slug}")

    config, ds_file = SECTION_REGISTRY[section_slug]
    ds_path = os.path.join(os.path.dirname(__file__), ds_file)
    if not os.path.exists(ds_path):
        raise FileNotFoundError(f"Golden dataset not found: {ds_path}")

    with open(ds_path, "r", encoding="utf-8") as f:
        ds = json.load(f)

    if isinstance(ds, list):
        return {"section": section_slug, "error": "Golden dataset is empty"}

    watch_topic = ds["watch_topic"]
    docs = ds["documents"]

    state = DispatchState(
        section_slug=section_slug,
        watch_topic=watch_topic,
        raw_docs=docs,
    )

    result = await classify(state, config)

    classified = result.get("classified_docs", [])
    classified_ids = {d["id"] for d in classified if d.get("relevant")}
    expected_ids = {d["id"] for d in docs if d.get("expected_relevant")}

    true_positives = len(classified_ids & expected_ids)
    false_positives = len(classified_ids - expected_ids)
    false_negatives = len(expected_ids - classified_ids)

    precision = true_positives / (true_positives + false_positives) if (true_positives + false_positives) > 0 else 0.0
    recall = true_positives / (true_positives + false_negatives) if (true_positives + false_negatives) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0

    metrics = {
        "section": section_slug,
        "watch_topic": watch_topic,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "true_positives": true_positives,
        "false_positives": false_positives,
        "false_negatives": false_negatives,
        "total_docs": len(docs),
        "embedding_filter_skipped": result.get("embedding_filter_skipped", False),
    }

    out_file = os.path.join(os.path.dirname(__file__), f"eval_results_{section_slug}.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return metrics


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--section", type=str, required=True)
    args = parser.parse_args()

    metrics = await evaluate_section(args.section)
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
