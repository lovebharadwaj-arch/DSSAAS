"""Anomaly-detection algorithms for tabular datasets."""

from __future__ import annotations

import numpy as np
import pandas as pd

from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.svm import OneClassSVM
from sklearn.covariance import EllipticEnvelope

from ..preprocessing import make_preprocessor


ANOMALY_DETECTORS = {
    "isolation_forest": IsolationForest,
    "local_outlier_factor": LocalOutlierFactor,
    "one_class_svm": OneClassSVM,
    "elliptic_envelope": EllipticEnvelope,
}


def run_anomaly_detection(
    data,
    algorithm: str = "isolation_forest",
    contamination: float = 0.05,
):
    """Detect unusual observations in a tabular dataset."""

    # ---------------------------------------------------------
    # Step 1: Validate input
    # ---------------------------------------------------------

    frame = (
        data.copy()
        if isinstance(data, pd.DataFrame)
        else pd.DataFrame(data)
    )

    if frame.empty or frame.shape[1] == 0:
        raise ValueError("Provide a non-empty dataset.")

    if len(frame) < 3:
        raise ValueError("At least three rows are required.")

    if algorithm not in ANOMALY_DETECTORS:
        supported = ", ".join(ANOMALY_DETECTORS.keys())

        raise ValueError(
            f"Unsupported anomaly-detection algorithm: {algorithm}. "
            f"Supported algorithms: {supported}"
        )

    if isinstance(contamination, bool):
        raise ValueError("contamination must be a number between 0 and 0.5.")

    try:
        contamination = float(contamination)
    except (TypeError, ValueError):
        raise ValueError(
            "contamination must be a number between 0 and 0.5."
        )

    if not 0 < contamination <= 0.5:
        raise ValueError(
            "contamination must be greater than 0 and at most 0.5."
        )

    # ---------------------------------------------------------
    # Step 2: Preprocess data
    # ---------------------------------------------------------

    preprocessor = make_preprocessor(
        frame,
        scale_numeric=True,
    )

    transformed = preprocessor.fit_transform(frame)

    transformed = np.asarray(
        transformed,
        dtype=np.float64,
    )

    if transformed.ndim != 2 or transformed.shape[1] == 0:
        raise ValueError(
            "Preprocessing did not produce usable features."
        )

    if not np.isfinite(transformed).all():
        raise ValueError(
            "Preprocessed data contains invalid numeric values."
        )

    n_samples, n_features = transformed.shape

    # Elliptic Envelope estimates a covariance structure.
    if algorithm == "elliptic_envelope" and n_samples <= n_features:
        raise ValueError(
            "Elliptic Envelope requires more rows than transformed features."
        )

    # ---------------------------------------------------------
    # Step 3: Configure detector
    # ---------------------------------------------------------

    if algorithm == "isolation_forest":

        detector = IsolationForest(
            contamination=contamination,
            n_estimators=100,
            random_state=42,
            n_jobs=1,
        )

        labels = detector.fit_predict(transformed)
        anomaly_scores = -detector.decision_function(transformed)

    elif algorithm == "local_outlier_factor":

        detector = LocalOutlierFactor(
            n_neighbors=min(20, n_samples - 1),
            contamination=contamination,
        )

        labels = detector.fit_predict(transformed)

        # More negative LOF scores indicate stronger outliers.
        anomaly_scores = -detector.negative_outlier_factor_

    elif algorithm == "one_class_svm":

        detector = OneClassSVM(
            kernel="rbf",
            gamma="scale",
            nu=contamination,
        )

        labels = detector.fit_predict(transformed)
        anomaly_scores = -detector.decision_function(transformed)

    elif algorithm == "elliptic_envelope":

        detector = EllipticEnvelope(
            contamination=contamination,
            random_state=42,
        )

        labels = detector.fit_predict(transformed)
        anomaly_scores = -detector.decision_function(transformed)

    # ---------------------------------------------------------
    # Step 4: Calculate results
    # ---------------------------------------------------------

    labels = np.asarray(labels)
    anomaly_scores = np.asarray(anomaly_scores)

    anomaly_indices = np.flatnonzero(labels == -1)
    normal_indices = np.flatnonzero(labels == 1)

    # ---------------------------------------------------------
    # Step 5: Return results
    # ---------------------------------------------------------

    return {
        "algorithm": algorithm,
        "total_rows": int(n_samples),
        "normal_count": int(len(normal_indices)),
        "anomaly_count": int(len(anomaly_indices)),
        "contamination": contamination,
        "anomaly_indices": [
            int(index) for index in anomaly_indices[:100]
        ],
        "assignments": [
            {
                "row_index": int(index),
                "label": int(labels[index]),
                "anomaly_score": float(anomaly_scores[index]),
            }
            for index in range(min(n_samples, 100))
        ],
    }
