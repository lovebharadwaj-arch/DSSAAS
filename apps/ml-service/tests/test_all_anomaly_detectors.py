import numpy as np
import pandas as pd

from machineLearning.unsupervised.anomaly_detection import (
    ANOMALY_DETECTORS,
    run_anomaly_detection,
)


# ---------------------------------------------------------
# Step 1: Generate normal observations
# ---------------------------------------------------------

rng = np.random.default_rng(42)

normal_data = rng.normal(
    loc=0,
    scale=1,
    size=(190, 3),
)

# ---------------------------------------------------------
# Step 2: Inject unusual observations
# ---------------------------------------------------------

anomaly_data = rng.normal(
    loc=8,
    scale=0.3,
    size=(10, 3),
)

X = np.vstack([normal_data, anomaly_data])

df = pd.DataFrame(
    X,
    columns=["feature_1", "feature_2", "feature_3"],
)

passed = 0
failed = 0

print("\nTesting all anomaly-detection algorithms...\n")

# ---------------------------------------------------------
# Step 3: Test every detector
# ---------------------------------------------------------

for algorithm in ANOMALY_DETECTORS:
    try:
        result = run_anomaly_detection(
            data=df,
            algorithm=algorithm,
            contamination=0.05,
        )

        assert result["algorithm"] == algorithm
        assert result["total_rows"] == 200

        assert (
            result["normal_count"] + result["anomaly_count"]
            == result["total_rows"]
        )

        assert result["anomaly_count"] > 0
        assert len(result["assignments"]) == 100
        assert len(result["anomaly_indices"]) <= 100

        for assignment in result["assignments"]:
            assert assignment["label"] in (-1, 1)
            assert np.isfinite(assignment["anomaly_score"])

        passed += 1

        print(f"PASS: {algorithm}")
        print(f"  Total rows: {result['total_rows']}")
        print(f"  Normal observations: {result['normal_count']}")
        print(f"  Anomalies detected: {result['anomaly_count']}")
        print(f"  Contamination: {result['contamination']}")

    except Exception as error:
        failed += 1

        print(f"FAIL: {algorithm}")
        print(f"  Error: {type(error).__name__}: {error}")

    print()

# ---------------------------------------------------------
# Step 4: Final summary
# ---------------------------------------------------------

print("=" * 45)
print(f"Total: {len(ANOMALY_DETECTORS)}")
print(f"Passed: {passed}")
print(f"Failed: {failed}")

if failed == 0:
    print("\nAll anomaly-detection algorithms passed.")
else:
    raise SystemExit(
        "\nSome anomaly-detection algorithms failed."
    )
