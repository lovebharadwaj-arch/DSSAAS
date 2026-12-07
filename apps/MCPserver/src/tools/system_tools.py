
from datetime import datetime, timezone

from src.config.settings import settings


def register_system_tools(server):

    @server.tool()
    def get_server_info() -> dict:
        """Get basic information about the DSSAAS MCP server."""

        return {
            "project": settings.PROJECT_NAME,
            "server": settings.MCP_SERVER_NAME,
            "version": settings.MCP_SERVER_VERSION,
            "api_url": settings.API_URL,
            "ml_service_url": settings.ML_URL,
            "status": "running",
        }

    @server.tool()
    def get_current_utc_time() -> dict:
        """Get the current UTC date and time."""

        return {
            "utc_time": datetime.now(timezone.utc).isoformat(),
        }
