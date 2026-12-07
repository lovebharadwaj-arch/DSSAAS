from fastapi import APIRouter, HTTPException

from computerVision.registry import get_cv_algorithms
from computerVision.service import ComputerVisionService
from computerVision.schemas import (
    CVBatchPredictionRequest,
    CVDatasetValidateRequest,
    CVPredictionRequest,
    CVProcessImageRequest,
    CVTrainingRequest,
)

router = APIRouter(prefix="/computer-vision", tags=["Computer Vision"])


@router.get("/algorithms")
def algorithms():
    return {"success": True, "algorithms": get_cv_algorithms()}


@router.post("/datasets/validate")
def validate_dataset(request: CVDatasetValidateRequest):
    try:
        return ComputerVisionService.validate_dataset(request.dataset_path, request.annotation_format)
    except (ValueError, FileNotFoundError) as error:
        status = 404 if isinstance(error, FileNotFoundError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/process-image")
def process_image(request: CVProcessImageRequest):
    try:
        return ComputerVisionService.process_image(request.image_path, request.width, request.height, request.normalize)
    except (ValueError, FileNotFoundError, RuntimeError) as error:
        status = 503 if isinstance(error, RuntimeError) else 404 if isinstance(error, FileNotFoundError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/train")
def train(request: CVTrainingRequest):
    try:
        return ComputerVisionService.train(request.model_dump())
    except (ValueError, RuntimeError, NotImplementedError) as error:
        status = 503 if isinstance(error, RuntimeError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/predict")
def predict(request: CVPredictionRequest):
    try:
        return ComputerVisionService.predict(request.model_id, request.image_path)
    except (ValueError, FileNotFoundError, RuntimeError) as error:
        status = 503 if isinstance(error, RuntimeError) else 404 if isinstance(error, FileNotFoundError) else 400
        raise HTTPException(status_code=status, detail=str(error)) from error


@router.post("/predict/batch")
def batch_predict(request: CVBatchPredictionRequest):
    try:
        return ComputerVisionService.batch_predict(request.model_id, request.image_paths)
    except (ValueError, FileNotFoundError, RuntimeError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
