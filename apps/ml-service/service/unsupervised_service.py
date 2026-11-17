"""Service layer for unsupervised machine learning."""

from typing import Any

import pandas as pd

from machineLearning.unsupervised import (
    run_clustering,
    reduce_dimensions,
    run_anomaly_detection,
)


def validate_rows(rows: list[dict[str, Any]]) -> pd.DataFrame:
    """Validate incoming dataset rows and convert them to a DataFrame."""

    if not rows:
        raise ValueError("Dataset cannot be empty.")

    frame = pd.DataFrame(rows)

    if frame.empty or frame.shape[1] == 0:
        raise ValueError("Provide a non-empty dataset.")

    return frame


def perform_clustering(
    rows: list[dict[str, Any]],
    algorithm: str = "kmeans",
    n_clusters: int = 3,
) -> dict[str, Any]:
    """Run a clustering algorithm on dataset rows."""

    frame = validate_rows(rows)

    result = run_clustering(
        data=frame,
        algorithm=algorithm,
        n_clusters=n_clusters,
    )

    return {
        "success": True,
        "operation": "clustering",
        "result": result,
    }


def perform_dimensionality_reduction(
    rows: list[dict[str, Any]],
    algorithm: str = "pca",
    n_components: int = 2,
) -> dict[str, Any]:
    """Run dimensionality reduction on dataset rows."""

    frame = validate_rows(rows)

    result = reduce_dimensions(
        data=frame,
        algorithm=algorithm,
        n_components=n_components,
    )

    return {
        "success": True,
        "operation": "dimensionality_reduction",
        "result": result,
    }


def perform_anomaly_detection(
    rows: list[dict[str, Any]],
    algorithm: str = "isolation_forest",
    contamination: float = 0.05,
) -> dict[str, Any]:
    """Run anomaly detection on dataset rows."""

    frame = validate_rows(rows)

    result = run_anomaly_detection(
        data=frame,
        algorithm=algorithm,
        contamination=contamination,
    )

    return {
        "success": True,
        "operation": "anomaly_detection",
        "result": result,
    }
