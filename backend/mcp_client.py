import json
import logging
import os
import sys
from typing import Any, Dict, List, Optional

from mcp.client.session import ClientSession
from mcp.client.stdio import StdioServerParameters, stdio_client

from mcp_server.resilience import get_all_source_health
from mcp_server.server import RESILIENT_TOOLS

logger = logging.getLogger(__name__)


def _parse_mcp_call_result(result: Any) -> Dict[str, Any]:
    """Extract JSON dict from an MCP CallToolResult."""
    structured = getattr(result, "structuredContent", None)
    if isinstance(structured, dict):
        return structured

    content = getattr(result, "content", None) or []
    for block in content:
        text = getattr(block, "text", None)
        if text:
            try:
                parsed = json.loads(text)
                if isinstance(parsed, dict):
                    return parsed
                return {"result": parsed}
            except json.JSONDecodeError:
                return {"raw_text": text}
    return {}


class MCPToolClient:
    """
    Unified MCP client that executes tools via:
    1. Streamable HTTP MCP server if MCP_SERVER_URL is set,
    2. Real stdio JSON-RPC subprocess against mcp_server/server.py when USE_MCP_PROTOCOL=true,
    3. Resilient in-process registry fallback (and honors unit-test TOOL_REGISTRY mocks).
    """

    def __init__(self, registry_override: Optional[Dict[str, Any]] = None) -> None:
        self._registry_override = registry_override

    async def list_tools(self) -> List[Dict[str, str]]:
        mcp_url = os.getenv("MCP_SERVER_URL")
        if mcp_url:
            try:
                from mcp.client.streamable_http import streamable_http_client

                async with streamable_http_client(mcp_url) as (read, write, _):
                    async with ClientSession(read, write) as session:
                        await session.initialize()
                        tools_resp = await session.list_tools()
                        return [
                            {"name": t.name, "description": t.description or ""}
                            for t in tools_resp.tools
                        ]
            except Exception as e:
                logger.warning(f"MCP HTTP list_tools failed ({mcp_url}), falling back locally: {e}")

        if os.getenv("USE_MCP_PROTOCOL", "").lower() == "true":
            try:
                params = StdioServerParameters(
                    command=sys.executable,
                    args=["-m", "mcp_server.server", "--transport", "stdio"],
                    env=os.environ.copy(),
                )
                async with stdio_client(params) as (read, write):
                    async with ClientSession(read, write) as session:
                        await session.initialize()
                        tools_resp = await session.list_tools()
                        return [
                            {"name": t.name, "description": t.description or ""}
                            for t in tools_resp.tools
                        ]
            except Exception as e:
                logger.warning(f"MCP stdio list_tools failed, falling back locally: {e}")

        return [
            {"name": name, "description": (fn.__doc__ or "").strip().splitlines()[0] if fn.__doc__ else ""}
            for name, fn in RESILIENT_TOOLS.items()
        ]

    async def call_tool(self, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        # Honor unit-test overrides cleanly if explicitly provided
        if self._registry_override is not None and tool_name in self._registry_override:
            return await self._registry_override[tool_name](**arguments)

        mcp_url = os.getenv("MCP_SERVER_URL")
        if mcp_url:
            try:
                from mcp.client.streamable_http import streamable_http_client

                async with streamable_http_client(mcp_url) as (read, write, _):
                    async with ClientSession(read, write) as session:
                        await session.initialize()
                        res = await session.call_tool(tool_name, arguments)
                        return _parse_mcp_call_result(res)
            except Exception as e:
                logger.warning(f"MCP HTTP call_tool({tool_name}) failed, falling back locally: {e}")

        if os.getenv("USE_MCP_PROTOCOL", "").lower() == "true":
            params = StdioServerParameters(
                command=sys.executable,
                args=["-m", "mcp_server.server", "--transport", "stdio"],
                env=os.environ.copy(),
            )
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    res = await session.call_tool(tool_name, arguments)
                    return _parse_mcp_call_result(res)

        if tool_name not in RESILIENT_TOOLS:
            raise KeyError(f"Unknown MCP tool: {tool_name}")
        return await RESILIENT_TOOLS[tool_name](**arguments)

    def source_health(self) -> Dict[str, Any]:
        return get_all_source_health()
