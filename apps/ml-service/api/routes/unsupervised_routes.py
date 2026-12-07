"""FastAPI routes for unsupervised machine learning."""

from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from service.unsupervised_service import (
    perform_clustering,
    perform_dimensionality_reduction,
    perform_anomaly_detection,
)

router = APIRouter(prefix="/unsupervised", tags=["Unsupervised Learning"])


class ClusteringRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1)
    algorithm: str = "kmeans"
    n_clusters: int = Field(default=3, ge=2, le=20)


class DimensionalityReductionRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1)
    algorithm: str = "pca"
    n_components: int = Field(default=2, ge=1, le=20)


class AnomalyDetectionRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1)
    algorithm: str = "isolation_forest"
    contamination: float = Field(default=0.05, gt=0, le=0.5)


@router.post("/clustering")
async def clustering(request: ClusteringRequest):
    try:
        return await run_in_threadpool(
            perform_clustering,
            rows=request.rows,
            algorithm=request.algorithm,
            n_clusters=request.n_clusters,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.post("/dimensionality-reduction")
async def dimensionality_reduction(
    request: DimensionalityReductionRequest,
):
    try:
        return await run_in_threadpool(
            perform_dimensionality_reduction,
            rows=request.rows,
            algorithm=request.algorithm,
            n_components=request.n_components,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.post("/anomaly-detection")
async def anomaly_detection(request: AnomalyDetectionRequest):
    try:
        return await run_in_threadpool(
            perform_anomaly_detection,
            rows=request.rows,
            algorithm=request.algorithm,
            contamination=request.contamination,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
