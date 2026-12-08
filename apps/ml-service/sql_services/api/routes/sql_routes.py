
import logging

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.encoders import jsonable_encoder

from sql_services.connection.connection_manager import (
    PostgresConnectionConfig,
    SQLConnectionError,
    sql_connection_manager,
)
from sql_services.schemas.connection_schema import (
    PostgreSQLConnectionRequest,
    ConnectionTestResponse,
    ConnectionRegistrationResponse,
    ConnectionCloseResponse,
)
from sql_services.query.query_executor import (
    sql_query_executor,
    SQLQueryExecutionError,
)
from sql_services.query.query_validator import SQLQueryValidationError
from sql_services.schemas.query_schema import (
    SQLQueryRequest,
    SQLQueryResponse,
)
from sql_services.analytics.schema_inspector import sql_schema_inspector
from sql_services.analytics.table_analyzer import (
    sql_table_analyzer,
    SQLTableAnalysisError,
)
from sql_services.analytics.aggregation import (
    sql_aggregation_engine,
    SQLAggregationError,
)
from sql_services.schemas.aggregation_schema import SQLAggregationRequest


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/sql",
    tags=["SQL Services"],
)


def build_connection_config(
    request: PostgreSQLConnectionRequest,
) -> PostgresConnectionConfig:
    return PostgresConnectionConfig(
        organization_id=request.organization_id,
        connection_id=request.connection_id,
        host=request.host,
        port=request.port,
        database=request.database,
        username=request.username,
        password=request.password.get_secret_value(),
        sslmode=request.sslmode,
    )


def get_registered_engine(
    organization_id: str,
    connection_id: str,
):
    try:
        engine = sql_connection_manager.get_engine(
            organization_id=organization_id,
            connection_id=connection_id,
        )
    except SQLConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SQL connection not found",
        ) from exc

    if engine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SQL connection not found",
        )

    return engine


# ---------------------------------------------------------
# CONNECTION MANAGEMENT
# ---------------------------------------------------------

@router.post(
    "/connections/test",
    response_model=ConnectionTestResponse,
)
def test_sql_connection(
    request: PostgreSQLConnectionRequest,
):
    try:
        config = build_connection_config(request)
        return sql_connection_manager.test_connection(config)

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except SQLConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.post(
    "/connections/register",
    response_model=ConnectionRegistrationResponse,
)
def register_sql_connection(
    request: PostgreSQLConnectionRequest,
):
    try:
        config = build_connection_config(request)
        return sql_connection_manager.register_connection(config)

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except SQLConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.delete(
    "/connections/{connection_id}",
    response_model=ConnectionCloseResponse,
)
def close_sql_connection(
    connection_id: str,
    organization_id: str = Query(..., min_length=1),
):
    closed = sql_connection_manager.close_connection(
        organization_id=organization_id,
        connection_id=connection_id,
    )

    if not closed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Connection not found",
        )

    return {
        "success": True,
        "message": "Database connection closed successfully",
    }


# ---------------------------------------------------------
# READ-ONLY SQL QUERY EXECUTION
# ---------------------------------------------------------

@router.post(
    "/connections/{connection_id}/query",
    response_model=SQLQueryResponse,
)
def execute_sql_query(
    connection_id: str,
    request: SQLQueryRequest,
    organization_id: str = Query(..., min_length=1),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        result = sql_query_executor.execute(
            engine=engine,
            query=request.query,
            parameters=request.parameters,
            max_rows=request.max_rows,
            timeout=request.timeout,
            dialect="postgres",
        )

        return jsonable_encoder(result)

    except SQLQueryValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except SQLQueryExecutionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


# ---------------------------------------------------------
# SCHEMA INSPECTION
# ---------------------------------------------------------

@router.get("/connections/{connection_id}/schemas")
def get_connection_schemas(
    connection_id: str,
    organization_id: str = Query(..., min_length=1),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        schemas = sql_schema_inspector.get_schemas(engine)

        return {
            "success": True,
            "connection_id": connection_id,
            "schemas": schemas,
        }

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception("Failed to retrieve SQL schemas")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve database schemas",
        ) from exc


@router.get("/connections/{connection_id}/tables")
def get_connection_tables(
    connection_id: str,
    organization_id: str = Query(..., min_length=1),
    schema: str = Query(
        default="public",
        min_length=1,
        max_length=128,
    ),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        tables = sql_schema_inspector.get_tables(
            engine,
            schema=schema,
        )

        return {
            "success": True,
            "connection_id": connection_id,
            "schema": schema,
            "tables": tables,
        }

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception("Failed to retrieve SQL tables")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve database tables",
        ) from exc


@router.get(
    "/connections/{connection_id}/tables/{table_name}"
)
def get_connection_table_details(
    connection_id: str,
    table_name: str,
    organization_id: str = Query(..., min_length=1),
    schema: str = Query(
        default="public",
        min_length=1,
        max_length=128,
    ),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        details = sql_schema_inspector.get_table_details(
            engine,
            table_name=table_name,
            schema=schema,
        )

        return {
            "success": True,
            "connection_id": connection_id,
            "schema": schema,
            "table": details,
        }

    except HTTPException:
        raise

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        logger.exception("Failed to retrieve SQL table details")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve table details",
        ) from exc


# ---------------------------------------------------------
# SQL TABLE PROFILING
# ---------------------------------------------------------

@router.get(
    "/connections/{connection_id}/tables/{table_name}/profile"
)
def get_connection_table_profile(
    connection_id: str,
    table_name: str,
    organization_id: str = Query(..., min_length=1),
    schema: str = Query(
        default="public",
        min_length=1,
        max_length=128,
    ),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        profile = sql_table_analyzer.analyze_table(
            engine,
            table_name=table_name,
            schema=schema,
        )

        return jsonable_encoder({
            "success": True,
            "connection_id": connection_id,
            "profile": profile,
        })

    except HTTPException:
        raise

    except SQLTableAnalysisError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        logger.exception("Failed to profile SQL table")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to analyze SQL table",
        ) from exc


# ---------------------------------------------------------
# SQL AGGREGATION
# ---------------------------------------------------------

@router.post(
    "/connections/{connection_id}/aggregate"
)
def aggregate_connection_table(
    connection_id: str,
    request: SQLAggregationRequest,
    organization_id: str = Query(..., min_length=1),
):
    try:
        engine = get_registered_engine(
            organization_id,
            connection_id,
        )

        result = sql_aggregation_engine.aggregate(
            engine=engine,
            table_name=request.table_name,
            group_by=request.group_by,
            aggregations=request.aggregations,
            schema=request.schema,
            limit=request.limit,
        )

        return jsonable_encoder(result)

    except HTTPException:
        raise

    except SQLAggregationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        logger.exception("SQL aggregation failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to aggregate SQL table",
        ) from exc



@router.delete("/organizations/{organization_id}/connections")
def close_organization_connections(
    organization_id: str,
):
    try:
        sql_connection_manager.close_organization(
            organization_id=organization_id,
        )

        return {
            "success": True,
            "organization_id": organization_id,
            "message": "All organization SQL connections closed",
        }

    except Exception as exc:
        logger.exception(
            "Failed to close organization SQL connections"
        )

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to close organization SQL connections",
        ) from exc
