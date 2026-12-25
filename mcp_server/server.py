import argparse
import functools
import os
import sys

# Ensure project root is importable whether run as `python mcp_server/server.py` or `python -m mcp_server.server`
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

try:
    from fastmcp import FastMCP  # mcp_server/venv & Docker
except ImportError:
    from mcp.server.mcpserver import MCPServer as FastMCP  # mcp >= 2.0 in backend/venv

from mcp_server.resilience import get_all_source_health, resilient_source_call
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

mcp = FastMCP("dispatch-tools")


def _wrap_resilient(tool_fn, source_name: str, ttl_seconds: float = 300.0):
    @functools.wraps(tool_fn)
    async def wrapper(*args, **kwargs):
        cache_key = f"{tool_fn.__name__}:{repr(args)}:{repr(sorted(kwargs.items()))}"
        return await resilient_source_call(
            source_name=source_name,
            cache_key=cache_key,
            fn=lambda: tool_fn(*args, **kwargs),
            ttl_seconds=ttl_seconds,
        )

    return wrapper


RAW_TOOL_SPECS = [
    ("congress", search_bills, 300.0),
    ("congress", get_bill_detail, 900.0),
    ("regulations", search_regulations, 300.0),
    ("regulations", get_docket_comments, 300.0),
    ("federal_register", search_federal_register, 300.0),
    ("federal_register", search_presidential_documents, 300.0),
    ("arxiv", search_arxiv, 300.0),
    ("sec_edgar", search_sec_filings, 300.0),
    ("uk_parliament", search_uk_bills, 300.0),
    ("uk_parliament", get_uk_bill_detail, 900.0),
    ("uk_legislation", search_uk_legislation, 300.0),
    ("uk_legislation", search_uk_statutory_instruments, 300.0),
    ("companies_house", search_companies_house, 300.0),
    ("canada_parliament", search_canada_bills, 300.0),
    ("eu_journal", search_eu_official_journal, 300.0),
    ("nse_india", search_nse_announcements, 300.0),
]

RESILIENT_TOOLS = {}
for source_name, fn, ttl in RAW_TOOL_SPECS:
    wrapped = _wrap_resilient(fn, source_name, ttl)
    RESILIENT_TOOLS[fn.__name__] = wrapped
    mcp.add_tool(wrapped)


async def get_source_health() -> dict:
    """Return circuit-breaker health status and latency metrics across all upstream connectors."""
    return {"sources": get_all_source_health()}


mcp.add_tool(get_source_health)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--transport", default=os.getenv("MCP_TRANSPORT", "stdio"))
    args = parser.parse_args()

    if args.transport in ("streamable-http", "sse"):
        mcp.run(transport=args.transport)
    else:
        mcp.run(transport="stdio")
