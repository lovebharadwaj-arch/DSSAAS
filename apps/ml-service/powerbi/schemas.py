from typing import Any, Literal

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=100_000)
    group_by: list[str] = Field(default_factory=list)
    aggregations: dict[str, Literal["sum", "avg", "count", "min", "max"]] = Field(default_factory=dict)
    filter_column: str | None = None
    filter_operator: Literal["equals", "not_equals", "contains", "greater_than", "less_than"] | None = None
    filter_value: str | None = None
    sort_column: str | None = None
    sort_direction: Literal["asc", "desc"] = "asc"
    limit: int = Field(default=1000, ge=1, le=100_000)


class ExportRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=100_000)
    name: str = Field(default="powerbi-dataset", min_length=1, max_length=120)
    format: Literal["csv", "json", "powerbi-schema"] = "csv"
