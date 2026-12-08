
from typing import Literal

from pydantic import BaseModel, Field, field_validator

class SQLAggregationRequest(BaseModel):
    schema: str = Field(default="public", min_length=1, max_length=128)

    group_by: list[str] = Field(default_factory=list)

    aggregations: dict[
        str,
        Literal["count", "sum", "avg", "min", "max"]
    ] = Field(..., min_length=1)

    limit: int = Field(default=1000, ge=1, le=10000)



AggregationFunction = Literal["count", "sum", "avg", "min", "max"]


class SQLAggregationRequest(BaseModel):
    schema: str = Field(default="public", min_length=1, max_length=128)

    group_by: list[str] = Field(default_factory=list)

    aggregations: dict[str, AggregationFunction] = Field(
        ...,
        min_length=1,
        description=(
            "Column-to-function mapping. "
            "Use '*' for count of all rows."
        ),
    )

    limit: int = Field(default=1000, ge=1, le=10000)

    @field_validator("group_by")
    @classmethod
    def validate_group_by(cls, columns: list[str]) -> list[str]:
        cleaned = [column.strip() for column in columns]

        if any(not column for column in cleaned):
            raise ValueError("Group-by column names cannot be empty.")

        if len(cleaned) != len(set(cleaned)):
            raise ValueError("Duplicate group-by columns are not allowed.")

        return cleaned

    @field_validator("aggregations")
    @classmethod
    def validate_aggregations(
        cls,
        aggregations: dict[str, AggregationFunction],
    ) -> dict[str, AggregationFunction]:
        cleaned = {
            column.strip(): function.lower()
            for column, function in aggregations.items()
        }

        if any(not column for column in cleaned):
            raise ValueError("Aggregation column names cannot be empty.")

        return cleaned
