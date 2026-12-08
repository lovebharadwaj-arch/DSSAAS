
from sqlalchemy import (
    Table,
    MetaData,
    select,
    func,
    case,
    Integer,
    Float,
    Numeric,
)

from sqlalchemy.engine import Engine

from sqlalchemy import inspect


class SQLTableAnalysisError(Exception):
    """Raised when table analysis fails."""


class SQLTableAnalyzer:
    """
    Performs basic profiling and statistical analysis
    of database tables.
    """

    NUMERIC_TYPES = (Integer, Float, Numeric)

    def analyze_table(
        self,
        engine: Engine,
        table_name: str,
        schema: str = "public",
    ) -> dict:

        if not table_name or not table_name.strip():
            raise ValueError("Table name is required.")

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

            columns = list(table.columns)

            if not columns:
                raise ValueError("Table has no columns.")

            # Build aggregate expressions.
            expressions = [
                func.count().label("total_rows")
            ]

            for index, column in enumerate(columns):
                expressions.append(
                    func.coalesce(
                        func.sum(
                            case(
                                (column.is_(None), 1),
                                else_=0,
                            )
                        ),
                        0,
                    ).label(f"null_{index}")
                )

                expressions.append(
                    func.count(
                        func.distinct(column)
                    ).label(f"distinct_{index}")
                )

                if isinstance(
                    column.type,
                    self.NUMERIC_TYPES,
                ):
                    expressions.extend([
                        func.min(column).label(
                            f"min_{index}"
                        ),
                        func.max(column).label(
                            f"max_{index}"
                        ),
                    ])

            statement = select(*expressions).select_from(table)

            with engine.connect() as connection:
                result = connection.execute(
                    statement
                ).mappings().one()

            total_rows = result["total_rows"]

            column_profiles = []

            for index, column in enumerate(columns):
                null_count = result[f"null_{index}"]

                profile = {
                    "column": column.name,
                    "data_type": str(column.type),
                    "nullable": column.nullable,
                    "null_count": null_count,
                    "null_percentage": (
                        round(
                            (null_count / total_rows) * 100,
                            2,
                        )
                        if total_rows else 0
                    ),
                    "distinct_count": result[
                        f"distinct_{index}"
                    ],
                }

                if isinstance(
                    column.type,
                    self.NUMERIC_TYPES,
                ):
                    profile["minimum"] = result[
                        f"min_{index}"
                    ]

                    profile["maximum"] = result[
                        f"max_{index}"
                    ]

                column_profiles.append(profile)

            return {
                "success": True,
                "schema": schema,
                "table": table_name,
                "total_rows": total_rows,
                "total_columns": len(columns),
                "columns": column_profiles,
            }

        except ValueError:
            raise

        except Exception as exc:
            raise SQLTableAnalysisError(
                "Unable to analyze the database table."
            ) from exc


sql_table_analyzer = SQLTableAnalyzer()
