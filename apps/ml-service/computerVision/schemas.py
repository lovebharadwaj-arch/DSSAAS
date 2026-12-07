from typing import Literal

from pydantic import BaseModel, Field


class CVDatasetValidateRequest(BaseModel):
    dataset_path: str = Field(min_length=1, max_length=4096)
    annotation_format: Literal["none", "coco", "yolo", "pascal_voc"] = "none"


class CVProcessImageRequest(BaseModel):
    image_path: str = Field(min_length=1, max_length=4096)
    width: int = Field(default=224, ge=32, le=4096)
    height: int = Field(default=224, ge=32, le=4096)
    normalize: bool = True


class CVTrainingRequest(BaseModel):
    dataset_path: str = Field(min_length=1, max_length=4096)
    task: Literal["image_classification", "object_detection", "segmentation", "ocr", "video_analysis"]
    architecture: str = Field(min_length=1, max_length=100)
    pretrained: bool = True
    epochs: int = Field(default=30, ge=1, le=300)
    batch_size: int = Field(default=16, ge=1, le=512)
    learning_rate: float = Field(default=0.001, gt=0, le=0.1)
    image_size: int = Field(default=224, ge=32, le=4096)
    optimizer: Literal["adam", "adamw", "sgd", "rmsprop"] = "adam"
    train_split: float = Field(default=0.8, ge=0.5, le=0.95)
    augmentation: bool = True


class CVPredictionRequest(BaseModel):
    model_id: str = Field(min_length=1, max_length=128)
    image_path: str = Field(min_length=1, max_length=4096)


class CVBatchPredictionRequest(BaseModel):
    model_id: str = Field(min_length=1, max_length=128)
    image_paths: list[str] = Field(min_length=1, max_length=100)
