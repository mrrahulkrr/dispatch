from typing import Dict, Any
from collections import defaultdict

# Region & Config Registry
REGIONS = {
    "US": {"name": "United States", "flag": "🇺🇸"},
    "UK": {"name": "United Kingdom", "flag": "🇬🇧"},
    "EU": {"name": "European Union", "flag": "🇪🇺"},
    "CA": {"name": "Canada", "flag": "🇨🇦"},
    "IN": {"name": "India", "flag": "🇮🇳"},
}

ALL_CONFIGS = []
CONFIGS: Dict[str, Dict[str, Any]] = defaultdict(dict)
FLAT_CONFIGS = {}

checkpointer = None
graphs = {}

def register_configs(configs):
    global ALL_CONFIGS, CONFIGS, FLAT_CONFIGS
    ALL_CONFIGS = configs
    for conf in ALL_CONFIGS:
        CONFIGS[conf.region][conf.slug] = conf
    FLAT_CONFIGS = {conf.slug: conf for conf in ALL_CONFIGS}
