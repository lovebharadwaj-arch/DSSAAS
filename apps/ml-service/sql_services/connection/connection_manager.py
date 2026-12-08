
from dataclasses import dataclass, field
from threading import RLock
from typing import Dict, Tuple

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, URL


class SQLConnectionError(Exception):
    """Raised when a database connection cannot be established."""


@dataclass
class PostgresConnectionConfig:
    organization_id: str
    connection_id: str
    host: str
    port: int
    database: str
    username: str
    password: str = field(repr=False)
    sslmode: str = "prefer"


class SQLConnectionManager:
    """
    Manages PostgreSQL connections for DSSAAS organizations.

    Each connection is scoped by organization_id and connection_id.
    """

    def __init__(self):
        self._engines: Dict[Tuple[str, str], Engine] = {}
        self._lock = RLock()

    @staticmethod
    def _validate_config(config: PostgresConnectionConfig):
        required_fields = {
            "organization_id": config.organization_id,
            "connection_id": config.connection_id,
            "host": config.host,
            "database": config.database,
            "username": config.username,
            "password": config.password,
        }

        for name, value in required_fields.items():
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} is required")

        if not 1 <= config.port <= 65535:
            raise ValueError("Invalid PostgreSQL port")

        allowed_ssl_modes = {
            "disable", "allow", "prefer",
            "require", "verify-ca", "verify-full"
        }

        if config.sslmode not in allowed_ssl_modes:
            raise ValueError("Invalid PostgreSQL SSL mode")

    @staticmethod
    def _build_engine(config: PostgresConnectionConfig) -> Engine:
        url = URL.create(
            drivername="postgresql+psycopg",
            username=config.username,
            password=config.password,
            host=config.host,
            port=config.port,
            database=config.database,
            query={"sslmode": config.sslmode},
        )

        return create_engine(
            url,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=5,
            pool_timeout=30,
            pool_recycle=1800,
            connect_args={"connect_timeout": 10},
        )

    def test_connection(
        self, config: PostgresConnectionConfig
    ) -> dict:
        """Test a connection without retaining its engine."""

        self._validate_config(config)
        engine = self._build_engine(config)

        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))

            return {
                "success": True,
                "message": "PostgreSQL connection successful",
            }

        except Exception as exc:
            raise SQLConnectionError(
                "Unable to connect to the PostgreSQL database. "
                "Check the connection settings and database availability."
            ) from exc

        finally:
            engine.dispose()

    def register_connection(
        self, config: PostgresConnectionConfig
    ) -> dict:
        """Verify and register a reusable connection pool."""

        self._validate_config(config)

        key = (config.organization_id, config.connection_id)
        engine = self._build_engine(config)

        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))

            with self._lock:
                old_engine = self._engines.get(key)
                self._engines[key] = engine

            if old_engine:
                old_engine.dispose()

            return {
                "success": True,
                "connection_id": config.connection_id,
                "message": "Database connection registered",
            }

        except Exception as exc:
            engine.dispose()
            raise SQLConnectionError(
                "Unable to register the PostgreSQL connection."
            ) from exc

    def ensure_connection(
        self, config: PostgresConnectionConfig
    ) -> dict:
        """Reuse a healthy connection or recreate it if necessary."""

        self._validate_config(config)

        key = (config.organization_id, config.connection_id)

        with self._lock:
            existing_engine = self._engines.get(key)

        if existing_engine is not None:
            try:
                with existing_engine.connect() as connection:
                    connection.execute(text("SELECT 1"))

                return {
                    "success": True,
                    "connection_id": config.connection_id,
                    "already_registered": True,
                    "message": "Existing database connection is healthy",
                }

            except Exception:
                with self._lock:
                    current_engine = self._engines.get(key)

                    if current_engine is existing_engine:
                        self._engines.pop(key, None)
                        existing_engine.dispose()

        result = self.register_connection(config)

        return {
            **result,
            "already_registered": False,
            "message": "Database connection recovered successfully",
        }

    def get_engine(
        self,
        organization_id: str,
        connection_id: str,
    ) -> Engine:
        """Retrieve an engine belonging to the specified organization."""

        key = (organization_id, connection_id)

        with self._lock:
            engine = self._engines.get(key)

        if engine is None:
            raise SQLConnectionError(
                "Database connection not found for this organization."
            )

        return engine

    def close_connection(
        self,
        organization_id: str,
        connection_id: str,
    ) -> bool:
        """Close and remove one organization's connection."""

        key = (organization_id, connection_id)

        with self._lock:
            engine = self._engines.pop(key, None)

        if engine is None:
            return False

        engine.dispose()
        return True

    def close_organization(self, organization_id: str):
        """Close all database connections for an organization."""

        with self._lock:
            keys = [
                key for key in self._engines
                if key[0] == organization_id
            ]

            engines = [
                self._engines.pop(key) for key in keys
            ]

        for engine in engines:
            engine.dispose()


# Shared manager instance for the SQL service
sql_connection_manager = SQLConnectionManager()
