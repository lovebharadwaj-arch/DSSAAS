from fastapi import APIRouter, HTTPException
from typing import Any, Literal
from pydantic import BaseModel, Field


from machineLearning.registry import get_algorithms
from service.ml_training_service import (
    train_model,
    predict_model,
    get_model_schema,
    get_model_artifact_status,
)

router = APIRouter( tags=["Models"])

# --------------------------------------------------
# Request Schemas
# --------------------------------------------------

class TrainingRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=10)
    target_column: str
    task: Literal["classification", "regression"]
    algorithm: str = "random_forest"

    test_size: float = Field(
        default=0.2,
        ge=0.1,
        le=0.4,
    )

    cv_folds: int = Field(
        default=5,
        ge=2,
        le=10,
    )


class PredictRequest(BaseModel):
    model_id: str
    input_data: dict[str, Any]


# --------------------------------------------------
# ML Algorithm Registry
# --------------------------------------------------

@router.get("/models/algorithms")
def list_ml_algorithms():
    return {
        "success": True,
        "algorithms": get_algorithms(),
    }


# --------------------------------------------------
# ML Model Training
# --------------------------------------------------

@router.post("/models/train")
def train_ml_model(request: TrainingRequest):
    try:
        return train_model(
            rows=request.rows,
            target_column=request.target_column,
            task=request.task,
            algorithm=request.algorithm,
            test_size=request.test_size,
            cv_folds=request.cv_folds,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error


# --------------------------------------------------
# ML Model Training
# --------------------------------------------------

@router.post("/models/train")
def train_ml_model(request: TrainingRequest):
    try:
        return train_ml_model(
            rows=request.rows,
            target_column=request.target_column,
            task=request.task,
            algorithm=request.algorithm,
            test_size=request.test_size,
            cv_folds=request.cv_folds,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

# --------------------------------------------------
# ML Model Prediction
# --------------------------------------------------

@router.post("/models/predict")
def predict(request: PredictRequest):
    try:
        return predict_model(
            model_id=request.model_id,
            input_data=request.input_data,
        )

    except FileNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

# --------------------------------------------------
# ML Model Schema Retrieval
# --------------------------------------------------

@router.get("/models/{model_id}/schema")
def model_schema(model_id: str):
    try:
        return get_model_schema(model_id)

    except FileNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

# --------------------------------------------------
# Model Artificts
# --------------------------------------------------

@router.get("/models/{model_id}/artifacts/status")
def model_artifact_status(model_id: str):
    try:
        return get_model_artifact_status(model_id)

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to check model artifact status.",
        )
