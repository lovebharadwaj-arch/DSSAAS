
"""Clustering algorithms for tabular datasets."""

from __future__ import annotations

import numpy as np
import pandas as pd

from sklearn.cluster import (
    AgglomerativeClustering,
    DBSCAN,
    KMeans,
    MiniBatchKMeans,
    MeanShift,
    SpectralClustering,
)

from sklearn.mixture import GaussianMixture

from sklearn.metrics import (
    silhouette_score,
    davies_bouldin_score,
    calinski_harabasz_score,
)

from ..preprocessing import make_preprocessor


# ========================================================
# 1. Clustering algorithm registry
# ========================================================

CLUSTERERS = {

    "kmeans": lambda n: KMeans(
        n_clusters=n,
        n_init=10,
        random_state=42,
    ),

    "mini_batch_kmeans": lambda n: MiniBatchKMeans(
        n_clusters=n,
        random_state=42,
        n_init=10,
    ),

    "dbscan": lambda n: DBSCAN(
        eps=0.5,
        min_samples=5,
    ),

    "agglomerative": lambda n: AgglomerativeClustering(
        n_clusters=n,
    ),

    "gaussian_mixture": lambda n: GaussianMixture(
        n_components=n,
        random_state=42,
    ),

    "mean_shift": lambda n: MeanShift(
        bin_seeding=True,
    ),

    "spectral": lambda n: SpectralClustering(
        n_clusters=n,
        affinity="nearest_neighbors",
        assign_labels="kmeans",
        random_state=42,
    ),
}


# ========================================================
# 2. Clustering evaluation
# ========================================================

def evaluate_clustering(transformed, labels):

    unique_labels = set(labels.tolist())

    # Ignore DBSCAN noise points for cluster quality metrics.
    valid_mask = labels != -1

    valid_data = transformed[valid_mask]
    valid_labels = labels[valid_mask]

    unique_valid_labels = set(valid_labels.tolist())

    metrics = {
        "silhouette_score": None,
        "davies_bouldin_score": None,
        "calinski_harabasz_score": None,
    }

    # Metrics require at least two clusters and fewer
    # clusters than observations.
    if 1 < len(unique_valid_labels) < len(valid_labels):

        try:
            metrics["silhouette_score"] = float(
                silhouette_score(valid_data, valid_labels)
            )

            metrics["davies_bouldin_score"] = float(
                davies_bouldin_score(valid_data, valid_labels)
            )

            metrics["calinski_harabasz_score"] = float(
                calinski_harabasz_score(valid_data, valid_labels)
            )

        except ValueError:
            pass

    return metrics


# ========================================================
# 3. Main clustering function
# ========================================================

def run_clustering(
    data,
    algorithm: str = "kmeans",
    n_clusters: int = 3,
):

    frame = (
        data.copy()
        if isinstance(data, pd.DataFrame)
        else pd.DataFrame(data)
    )

    if frame.empty or frame.shape[1] == 0:
        raise ValueError(
            "Provide a non-empty dataset for clustering."
        )

    if algorithm not in CLUSTERERS:
        raise ValueError(
            f"Unsupported clustering algorithm: {algorithm}"
        )

    try:
        n_clusters = int(n_clusters)
    except (TypeError, ValueError):
        raise ValueError(
            "n_clusters must be an integer."
        )

    if not 2 <= n_clusters <= 20:
        raise ValueError(
            "n_clusters must be between 2 and 20."
        )

    if len(frame) < n_clusters:
        raise ValueError(
            "n_clusters cannot exceed the number of rows."
        )

    # ----------------------------------------------------
    # Preprocessing
    # ----------------------------------------------------

    preprocessor = make_preprocessor(
        frame,
        scale_numeric=True,
    )

    transformed = preprocessor.fit_transform(frame)

    if not np.isfinite(transformed).all():
        raise ValueError(
            "The preprocessed data contains non-finite values."
        )

    # ----------------------------------------------------
    # Create and train clusterer
    # ----------------------------------------------------

    clusterer = CLUSTERERS[algorithm](n_clusters)

    if algorithm == "gaussian_mixture":
        clusterer.fit(transformed)
        labels = clusterer.predict(transformed)

    else:
        labels = clusterer.fit_predict(transformed)

    labels = np.asarray(labels)

    # ----------------------------------------------------
    # Calculate evaluation metrics
    # ----------------------------------------------------

    metrics = evaluate_clustering(
        transformed,
        labels,
    )

    unique_labels = set(labels.tolist())

    cluster_count = len(
        unique_labels - {-1}
    )

    noise_points = (
        int((labels == -1).sum())
        if algorithm == "dbscan"
        else 0
    )

    # ----------------------------------------------------
    # Return results
    # ----------------------------------------------------

    return {

        "algorithm": algorithm,

        "total_rows": int(len(frame)),

        "cluster_count": int(cluster_count),

        "noise_points": noise_points,

        "metrics": metrics,

        # Keep existing response field for compatibility.
        "silhouette_score": metrics["silhouette_score"],

        "assignments": [
            {
                "row_index": int(index),
                "cluster": int(label),
            }
            for index, label in enumerate(
                labels[:100].tolist()
            )
        ],
    }
