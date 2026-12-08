
from typing import Any

from sqlalchemy import (
    Table,
    MetaData,
    select,
    func,
    inspect,
)

from sqlalchemy.engine import Engine


class SQLAggregationError(Exception):
    """Raised when an aggregation operation fails."""


class SQLAggregationEngine:
    """
    Performs safe, programmatic SQL aggregations
    using SQLAlchemy Core.
    """

    ALLOWED_FUNCTIONS = {
        "count": func.count,
        "sum": func.sum,
        "avg": func.avg,
        "min": func.min,
        "max": func.max,
    }

    def aggregate(
        self,
        engine: Engine,
        table_name: str,
        group_by: list[str] | None = None,
        aggregations: dict[str, str] | None = None,
        schema: str = "public",
        limit: int = 1000,
    ) -> dict:

        group_by = group_by or []
        aggregations = aggregations or {}

        if not table_name or not table_name.strip():
            raise ValueError("Table name is required.")

        if not aggregations:
            raise ValueError(
                "At least one aggregation is required."
            )

        if not 1 <= limit <= 10000:
            raise ValueError(
                "Limit must be between 1 and 10000."
            )

        try:
            inspector = inspect(engine)

            available_tables = inspector.get_table_names(
                schema=schema
            )

            if table_name not in available_tables:
                raise ValueError("Table not found.")

            metadata = MetaData()

            table = Table(
                table_name,
                metadata,
                schema=schema,
                autoload_with=engine,
            )

            available_columns = {
                column.name: column
                for column in table.columns
            }

            # Validate grouping columns.
            for column_name in group_by:
                if column_name not in available_columns:
                    raise ValueError(
                        f"Invalid group column: {column_name}"
                    )

            selected_columns = []

            for column_name in group_by:
                selected_columns.append(
                    available_columns[column_name]
                )

            # Build aggregate expressions.
            for column_name, function_name in aggregations.items():

                if function_name not in self.ALLOWED_FUNCTIONS:
                    raise ValueError(
                        f"Unsupported aggregation: {function_name}"
                    )

                if (
                    column_name != "*"
                    and column_name not in available_columns
                ):
                    raise ValueError(
                        f"Invalid aggregation column: {column_name}"
                    )

                if function_name == "count" and column_name == "*":
                    expression = func.count()
                else:
                    column = available_columns[column_name]

                    expression = self.ALLOWED_FUNCTIONS[
                        function_name
                    ](column)

                expression = expression.label(
                    f"{function_name}_{column_name.replace('*', 'all')}"
                )

                selected_columns.append(expression)

            statement = select(
                *selected_columns
            ).select_from(table)

            if group_by:
                statement = statement.group_by(
                    *[
                        available_columns[name]
                        for name in group_by
                    ]
                )

            statement = statement.limit(limit)

            with engine.connect() as connection:
                result = connection.execute(
                    statement
                )

                rows = [
                    dict(row._mapping)
                    for row in result
                ]

            return {
                "success": True,
                "table": table_name,
                "group_by": group_by,
                "aggregations": aggregations,
                "rows": rows,
                "row_count": len(rows),
            }

        except ValueError:
            raise

        except Exception as exc:
            raise SQLAggregationError(
                "Unable to perform SQL aggregation."
            ) from exc


sql_aggregation_engine = SQLAggregationEngine()
