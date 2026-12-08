
import sqlglot

from sqlglot import exp


class SQLQueryValidationError(Exception):
    """Raised when a SQL query is invalid or not permitted."""


class SQLQueryValidator:
    """
    Validates read-only SQL queries before execution.

    Supports SELECT statements only.
    """

    ALLOWED_STATEMENTS = (exp.Select,)

    def validate(self, query: str, dialect: str = "postgres") -> bool:
        if not isinstance(query, str) or not query.strip():
            raise SQLQueryValidationError(
                "SQL query cannot be empty."
            )

        try:
            statements = sqlglot.parse(
                query,
                read=dialect,
            )

            if not statements or any(
                statement is None for statement in statements
            ):
                raise SQLQueryValidationError(
                    "Invalid SQL query."
                )

            # Exactly one SQL statement is allowed.
            if len(statements) != 1:
                raise SQLQueryValidationError(
                    "Only one SQL statement is allowed."
                )

            statement = statements[0]

            if not isinstance(statement, self.ALLOWED_STATEMENTS):
                raise SQLQueryValidationError(
                    "Only SELECT queries are allowed."
                )

            # Block SELECT INTO, which can create a table.
            if statement.find(exp.Into):
                raise SQLQueryValidationError(
                    "SELECT INTO statements are not allowed."
                )

            # Reject locking clauses in the initial read-only mode.
            if statement.args.get("locks"):
                raise SQLQueryValidationError(
                    "Locking clauses are not allowed."
                )

            return True

        except SQLQueryValidationError:
            raise

        except Exception as exc:
            raise SQLQueryValidationError(
                "Unable to parse SQL query."
            ) from exc


sql_query_validator = SQLQueryValidator()
