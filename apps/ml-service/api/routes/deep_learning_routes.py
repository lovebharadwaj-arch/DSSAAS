from fastapi import APIRouter, HTTPException

from deepLearning.registry import get_deep_learning_algorithms
from deepLearning.service import DeepLearningService
from schemas.deep_learning_schema import (
    DeepLearningPredictionRequest,
    DeepLearningRetrainRequest,
    DeepLearningTrainingRequest,
)

router = APIRouter(prefix="/deep-learning", tags=["Deep Learning"])


@router.get("/algorithms")
def algorithms():
    return {"success": True, "algorithms": get_deep_learning_algorithms()}


@router.post("/train")
def train(request: DeepLearningTrainingRequest):
    try:
        supported_tabular = {
            "ann_classifier",
            "ann_regressor",
            "autoencoder",
        }
        if request.architecture not in supported_tabular:
            raise NotImplementedError(
                "This architecture is registered and will be enabled in the modular model adapters."
            )
        return DeepLearningService.train_tabular(request.model_dump())
    except (ValueError, RuntimeError, NotImplementedError) as error:
        status = 503 if isinstance(error, RuntimeError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/retrain")
def retrain(request: DeepLearningRetrainRequest):
    try:
        payload = request.model_dump()
        payload.pop("source_model_id", None)
        return DeepLearningService.train_tabular(payload)
    except (ValueError, RuntimeError, NotImplementedError) as error:
        status = 503 if isinstance(error, RuntimeError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/predict")
def predict(request: DeepLearningPredictionRequest):
    try:
        return DeepLearningService.predict_tabular(
            request.model_id,
            request.input_data,
        )
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except (ValueError, RuntimeError, NotImplementedError) as error:
        status = 503 if isinstance(error, RuntimeError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error
