
import asyncio
import sys

from mcp.server.mcpserver import MCPServer

from src.config.settings import settings
from src.tools.system_tools import register_system_tools


server = MCPServer(
    name=settings.MCP_SERVER_NAME,
    title="DSSAAS MCP Server",
    description="Model Context Protocol server for the DSSAAS platform.",
    instructions=(
        "You are connected to the DSSAAS platform. "
        "Use the available tools to interact with DSSAAS services."
    ),
    version=settings.MCP_SERVER_VERSION,
)

register_system_tools(server)


async def main():
    print(
        "Starting DSSAAS MCP Server...",
        file=sys.stderr,
    )

    await server.run_stdio_async()


if __name__ == "__main__":
    asyncio.run(main())
