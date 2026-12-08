
from typing import Any

from pydantic import BaseModel, Field


class SQLQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=50000)

    parameters: dict[str, Any] = Field(default_factory=dict)

    max_rows: int = Field(default=1000, ge=1, le=10000)

    timeout: int = Field(default=30, ge=1, le=120)


class SQLQueryResponse(BaseModel):
    success: bool
    columns: list[str]
    rows: list[dict[str, Any]]
    row_count: int
    truncated: bool
    execution_time_ms: float
