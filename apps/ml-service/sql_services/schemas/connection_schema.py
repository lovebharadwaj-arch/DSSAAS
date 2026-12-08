
from typing import Literal

from pydantic import BaseModel, Field, SecretStr, field_validator


class PostgreSQLConnectionRequest(BaseModel):
    """Request schema for connecting to a PostgreSQL database."""

    organization_id: str = Field(
        ...,
        min_length=1,
        max_length=128
    )

    connection_id: str = Field(
        ...,
        min_length=1,
        max_length=128
    )

    host: str = Field(
        ...,
        min_length=1,
        max_length=255
    )

    port: int = Field(
        default=5432,
        ge=1,
        le=65535
    )

    database: str = Field(
        ...,
        min_length=1,
        max_length=128
    )

    username: str = Field(
        ...,
        min_length=1,
        max_length=128
    )

    password: SecretStr

    sslmode: Literal[
        "disable",
        "allow",
        "prefer",
        "require",
        "verify-ca",
        "verify-full"
    ] = "prefer"

    @field_validator(
        "organization_id",
        "connection_id",
        "host",
        "database",
        "username"
    )
    @classmethod
    def validate_non_empty(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("This field cannot be empty")

        return value


class ConnectionTestResponse(BaseModel):
    success: bool
    message: str


class ConnectionRegistrationResponse(BaseModel):
    success: bool
    connection_id: str
    message: str


class ConnectionCloseResponse(BaseModel):
    success: bool
    message: str
