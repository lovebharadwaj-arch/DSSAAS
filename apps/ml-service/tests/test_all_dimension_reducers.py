import pandas as pd
from sklearn.datasets import make_blobs

from machineLearning.unsupervised.dimensionality_reduction import (
    DIMENSION_REDUCERS,
    reduce_dimensions,
)


# Create a dataset with 240 rows and 5 features.
X, _ = make_blobs(
    n_samples=240,
    centers=3,
    n_features=5,
    cluster_std=1.0,
    random_state=42,
)

df = pd.DataFrame(
    X,
    columns=[
        "feature_1",
        "feature_2",
        "feature_3",
        "feature_4",
        "feature_5",
    ],
)

passed = 0
failed = 0

print("\nTesting all dimensionality-reduction algorithms...\n")

for algorithm in DIMENSION_REDUCERS:
    try:
        result = reduce_dimensions(
            data=df,
            algorithm=algorithm,
            n_components=2,
        )

        assert result["algorithm"] == algorithm
        assert result["n_components"] == 2
        assert len(result["rows"]) == 100

        for row in result["rows"]:
            assert len(row["components"]) == 2

        explained_variance = result["explained_variance_ratio"]

        if explained_variance is not None:
            assert len(explained_variance) == 2

        passed += 1

        print(f"PASS: {algorithm}")
        print(f"  Components: {result['n_components']}")
        print(f"  Output rows: {len(result['rows'])}")
        print(f"  Explained variance: {explained_variance}")

    except Exception as error:
        failed += 1
        print(f"FAIL: {algorithm}")
        print(f"  Error: {type(error).__name__}: {error}")

    print()

print("=" * 45)
print(f"Total: {len(DIMENSION_REDUCERS)}")
print(f"Passed: {passed}")
print(f"Failed: {failed}")

if failed == 0:
    print("\nAll dimensionality-reduction algorithms passed.")
else:
    raise SystemExit(
        "\nSome dimensionality-reduction algorithms failed."
    )
