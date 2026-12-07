from typing import Any, Literal
from pydantic import BaseModel, Field


class DeepLearningTrainingRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=10, max_length=50000)
    target_column: str | None = None
    task: Literal["classification", "regression", "sequence_prediction", "representation_learning", "text_classification"]
    architecture: Literal[
        "ann_classifier", "ann_regressor", "autoencoder", "cnn_classifier",
        "conv_autoencoder", "rnn", "lstm", "gru", "text_classifier", "transformer_encoder",
    ]
    epochs: int = Field(default=30, ge=1, le=300)
    batch_size: int = Field(default=32, ge=1, le=1024)
    learning_rate: float = Field(default=0.001, gt=0, le=0.1)
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    hidden_sizes: list[int] = Field(default_factory=lambda: [128, 64], max_length=10)
    dropout: float = Field(default=0.2, ge=0, le=0.8)
    activation: Literal["relu", "tanh", "gelu", "sigmoid", "softmax"] = "relu"
    optimizer: Literal["adam", "sgd", "adamw", "rmsprop"] = "adam"
    early_stopping: bool = True
    patience: int = Field(default=5, ge=1, le=50)
    regularization: float = Field(default=0.0, ge=0, le=1)
    sequence_length: int = Field(default=7, ge=2, le=365)


class DeepLearningPredictionRequest(BaseModel):
    model_id: str = Field(min_length=1, max_length=128)
    input_data: dict[str, Any]


class DeepLearningRetrainRequest(DeepLearningTrainingRequest):
    source_model_id: str = Field(min_length=1, max_length=128)
