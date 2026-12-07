import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    PROJECT_NAME = "DSSAAS"
    MCP_SERVER_NAME = "dssaas-mcp-server"
    MCP_SERVER_VERSION = "0.1.0"

    API_URL = os.getenv(
        "DSSAAS_API_URL",
        "http://127.0.0.1:5000"
    )

    ML_URL = os.getenv(
        "DSSAAS_ML_URL",
        "http://127.0.0.1:8000"
    )


settings = Settings()
