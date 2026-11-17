import pandas as pd
from sklearn.datasets import make_blobs

from machineLearning.unsupervised.clustering import (
    CLUSTERERS,
    run_clustering,
)


# Create a dataset containing three natural clusters.
X, _ = make_blobs(
    n_samples=240,
    centers=3,
    n_features=3,
    cluster_std=0.7,
    random_state=42,
)

df = pd.DataFrame(
    X,
    columns=["feature_1", "feature_2", "feature_3"],
)

passed = 0
failed = 0

print("\nTesting all clustering algorithms...\n")

for algorithm in CLUSTERERS:
    try:
        result = run_clustering(
            data=df,
            algorithm=algorithm,
            n_clusters=3,
        )

        assert result["total_rows"] == 240
        assert result["cluster_count"] >= 0
        assert len(result["assignments"]) == 100
        assert isinstance(result["metrics"], dict)

        passed += 1

        print(f"PASS: {algorithm}")
        print(f"  Clusters: {result['cluster_count']}")
        print(f"  Noise points: {result['noise_points']}")
        print(f"  Metrics: {result['metrics']}")

    except Exception as error:
        failed += 1
        print(f"FAIL: {algorithm}")
        print(f"  Error: {error}")

    print()

print("=" * 45)
print(f"Total: {len(CLUSTERERS)}")
print(f"Passed: {passed}")
print(f"Failed: {failed}")

if failed == 0:
    print("\nAll clustering algorithms passed.")
else:
    raise SystemExit("\nSome clustering algorithms failed.")
