"""Dimensionality-reduction algorithms."""

from __future__ import annotations

import numpy as np
import pandas as pd

from sklearn.decomposition import (
    FactorAnalysis,
    KernelPCA,
    NMF,
    PCA,
    TruncatedSVD,
)
from sklearn.manifold import Isomap

from ..preprocessing import make_preprocessor


DIMENSION_REDUCERS = {
    "pca": PCA,
    "truncated_svd": TruncatedSVD,
    "kernel_pca": KernelPCA,
    "isomap": Isomap,
    "factor_analysis": FactorAnalysis,
    "nmf": NMF,
}


def reduce_dimensions(
    data,
    algorithm: str = "pca",
    n_components: int = 2,
):
    """Preprocess tabular data and reduce its dimensionality."""

    # ---------------------------------------------------------
    # Step 1: Validate input data
    # ---------------------------------------------------------

    frame = (
        data.copy()
        if isinstance(data, pd.DataFrame)
        else pd.DataFrame(data)
    )

    if frame.empty or frame.shape[1] == 0:
        raise ValueError("Provide a non-empty dataset.")

    if len(frame) < 2:
        raise ValueError("At least two rows are required.")

    if algorithm not in DIMENSION_REDUCERS:
        supported = ", ".join(DIMENSION_REDUCERS.keys())

        raise ValueError(
            f"Unsupported dimensionality-reduction algorithm: "
            f"{algorithm}. Supported algorithms: {supported}"
        )

    if isinstance(n_components, bool):
        raise ValueError("n_components must be a positive integer.")

    try:
        n_components = int(n_components)
    except (TypeError, ValueError):
        raise ValueError(
            "n_components must be a positive integer."
        )

    if n_components < 1 or n_components > 20:
        raise ValueError(
            "n_components must be between 1 and 20."
        )

    # ---------------------------------------------------------
    # Step 2: Preprocess the dataset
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

    # Most algorithms in this module require components
    # not to exceed the smaller transformed dimension.
    if n_components > min(n_samples, n_features):
        raise ValueError(
            f"n_components cannot exceed the smaller transformed "
            f"dimension ({min(n_samples, n_features)})."
        )

    # ---------------------------------------------------------
    # Step 3: Configure the selected algorithm
    # ---------------------------------------------------------

    if algorithm == "pca":

        reducer = PCA(
            n_components=n_components,
            random_state=42,
        )

    elif algorithm == "truncated_svd":

        reducer = TruncatedSVD(
            n_components=n_components,
            random_state=42,
        )

    elif algorithm == "kernel_pca":

        reducer = KernelPCA(
            n_components=n_components,
            kernel="rbf",
            random_state=42,
        )

    elif algorithm == "isomap":

        reducer = Isomap(
            n_neighbors=min(5, n_samples - 1),
            n_components=n_components,
        )

    elif algorithm == "factor_analysis":

        reducer = FactorAnalysis(
            n_components=n_components,
            random_state=42,
        )

    elif algorithm == "nmf":

        # NMF requires non-negative input.
        # StandardScaler can produce negative values,
        # so shift each feature to a non-negative range.
        feature_minimums = np.minimum(
            transformed.min(axis=0),
            0,
        )

        nmf_input = transformed - feature_minimums

        reducer = NMF(
            n_components=n_components,
            init="nndsvda",
            max_iter=1000,
            random_state=42,
        )

        transformed = nmf_input

    # ---------------------------------------------------------
    # Step 4: Fit and transform
    # ---------------------------------------------------------

    result = reducer.fit_transform(transformed)

    if not np.isfinite(result).all():
        raise ValueError(
            "Dimensionality reduction produced invalid values."
        )

    # ---------------------------------------------------------
    # Step 5: Extract explained variance when available
    # ---------------------------------------------------------

    explained_variance = None

    if hasattr(reducer, "explained_variance_ratio_"):
        explained_variance = [
            float(value)
            for value in reducer.explained_variance_ratio_.tolist()
        ]

    # ---------------------------------------------------------
    # Step 6: Prepare response
    # ---------------------------------------------------------

    return {
        "algorithm": algorithm,
        "n_components": n_components,
        "explained_variance_ratio": explained_variance,
        "rows": [
            {
                "row_index": int(index),
                "components": [
                    float(value)
                    for value in row
                ],
            }
            for index, row in enumerate(result[:100].tolist())
        ],
    }
