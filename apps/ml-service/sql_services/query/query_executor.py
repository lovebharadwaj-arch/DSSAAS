
import time
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine

from sql_services.query.query_validator import (
    sql_query_validator,
    SQLQueryValidationError,
)


class SQLQueryExecutionError(Exception):
    """Raised when SQL query execution fails."""


class SQLQueryExecutor:
    """
    Executes validated, read-only SQL queries.
    """

    DEFAULT_MAX_ROWS = 1000
    MAX_ALLOWED_ROWS = 10000
    DEFAULT_TIMEOUT = 30

    def execute(
        self,
        engine: Engine,
        query: str,
        parameters: dict[str, Any] | None = None,
        max_rows: int = DEFAULT_MAX_ROWS,
        timeout: int = DEFAULT_TIMEOUT,
        dialect: str = "postgres",
    ) -> dict:

        if not 1 <= max_rows <= self.MAX_ALLOWED_ROWS:
            raise ValueError(
                f"max_rows must be between 1 and {self.MAX_ALLOWED_ROWS}"
            )

        if not 1 <= timeout <= 120:
            raise ValueError(
                "timeout must be between 1 and 120 seconds"
            )

        sql_query_validator.validate(
            query=query,
            dialect=dialect,
        )

        parameters = parameters or {}

        if not isinstance(parameters, dict):
            raise ValueError("Query parameters must be an object.")

        start_time = time.perf_counter()

        try:
            with engine.connect() as connection:
                with connection.begin():
                    if dialect == "postgress":
                        connection.excute(
                            text("SET TRANSACTION READ ONLY")
                        )

                        connection.excute(
                            text(
                                 "SELECT set_config("
                                 "'statement_timeout', :timeout, true)"
                            ),
                            {"timeout": f"{timeout}s"},
                        )


                    result = connection.execute(
                        text(query),
                        parameters,
                    )

                    columns = list(result.keys())

                    # Fetch one extra row to detect truncation.
                    fetched_rows = result.fetchmany(max_rows + 1)

                    truncated = len(fetched_rows) > max_rows

                    rows = [
                        dict(row._mapping)
                        for row in fetched_rows[:max_rows]
                    ]

            execution_time = round(
                (time.perf_counter() - start_time) * 1000,
                2,
            )

            return {
                "success": True,
                "columns": columns,
                "rows": rows,
                "row_count": len(rows),
                "truncated": truncated,
                "execution_time_ms": execution_time,
            }

        except Exception as exc:
            raise SQLQueryExecutionError(
                "SQL query execution failed."
            ) from exc


sql_query_executor = SQLQueryExecutor()
