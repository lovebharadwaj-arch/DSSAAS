
from sqlalchemy import inspect
from sqlalchemy.engine import Engine

from sql_services.connection.connection_manager import (
    SQLConnectionError,
)


class SQLSchemaInspector:
    """
    Inspects database schemas, tables, columns,
    primary keys and foreign keys.
    """

    def get_schemas(self, engine: Engine) -> list:
        try:
            inspector = inspect(engine)

            schemas = inspector.get_schema_names()

            # Exclude PostgreSQL internal schemas.
            excluded = {
                "information_schema",
                "pg_catalog",
            }

            return [
                schema
                for schema in schemas
                if schema not in excluded
            ]

        except Exception as exc:
            raise SQLConnectionError(
                "Unable to retrieve database schemas."
            ) from exc

    def get_tables(
        self,
        engine: Engine,
        schema: str = "public",
    ) -> dict:
        try:
            inspector = inspect(engine)

            tables = inspector.get_table_names(
                schema=schema
            )

            views = inspector.get_view_names(
                schema=schema
            )

            return {
                "schema": schema,
                "tables": tables,
                "views": views,
                "total_tables": len(tables),
                "total_views": len(views),
            }

        except Exception as exc:
            raise SQLConnectionError(
                "Unable to retrieve database tables."
            ) from exc

    def get_table_details(
        self,
        engine: Engine,
        table_name: str,
        schema: str = "public",
    ) -> dict:
        try:
            inspector = inspect(engine)

            # Confirm that the requested table exists.
            tables = inspector.get_table_names(
                schema=schema
            )

            views = inspector.get_view_names(
                schema=schema
            )

            if table_name not in tables and table_name not in views:
                raise ValueError("Table or view not found")

            columns = inspector.get_columns(
                table_name,
                schema=schema,
            )

            primary_key = inspector.get_pk_constraint(
                table_name,
                schema=schema,
            )

            foreign_keys = inspector.get_foreign_keys(
                table_name,
                schema=schema,
            )

            column_details = []

            for column in columns:
                column_details.append({
                    "name": column["name"],
                    "type": str(column["type"]),
                    "nullable": column["nullable"],
                    "default": (
                        str(column["default"])
                        if column["default"] is not None
                        else None
                    ),
                    "primary_key": (
                        column["name"]
                        in primary_key.get(
                            "constrained_columns", []
                        )
                    ),
                })

            return {
                "schema": schema,
                "table": table_name,
                "columns": column_details,
                "primary_key": primary_key,
                "foreign_keys": foreign_keys,
                "total_columns": len(column_details),
            }

        except ValueError:
            raise

        except Exception as exc:
            raise SQLConnectionError(
                "Unable to retrieve table details."
            ) from exc


sql_schema_inspector = SQLSchemaInspector()
