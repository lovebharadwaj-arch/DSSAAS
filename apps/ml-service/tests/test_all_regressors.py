
import numpy as np
import pandas as pd

from machineLearning.supervised.regression import REGRESSORS
from machineLearning.supervised.trainer import train_supervised


# --------------------------------------------------------
# 1. Create a learnable regression dataset
# --------------------------------------------------------

np.random.seed(42)

rows = 200

size = np.random.randint(500, 3000, rows)
bedrooms = np.random.randint(1, 6, rows)
age = np.random.randint(1, 40, rows)

price = (
    size * 150
    + bedrooms * 12000
    - age * 1800
    + np.random.normal(0, 15000, rows)
)

df = pd.DataFrame({
    "size": size,
    "bedrooms": bedrooms,
    "age": age,
    "price": price,
})


# --------------------------------------------------------
# 2. Test every registered regression algorithm
# --------------------------------------------------------

passed = []
failed = []

print(f"\nTotal regressors: {len(REGRESSORS)}")

for algorithm in REGRESSORS:

    print(f"\nTesting: {algorithm}")

    try:
        result = train_supervised(
            data=df,
            target_column="price",
            task="regression",
            algorithm=algorithm,
            test_size=0.2,
            cv_folds=5,
        )

        metrics = result["metrics"]
        cv = result["cross_validation"]

        if cv["status"] != "completed":
            raise RuntimeError(
                f"Cross-validation status: {cv['status']}"
            )

        print("MAE:", metrics["mae"])
        print("RMSE:", metrics["rmse"])
        print("R2:", metrics["r2"])

        print("CV folds:", cv["folds"])
        print("CV MAE:", cv["metrics"]["mae"]["mean"])
        print("CV RMSE:", cv["metrics"]["rmse"]["mean"])
        print("CV R2:", cv["metrics"]["r2"]["mean"])

        passed.append(algorithm)

    except Exception as error:

        failed.append({
            "algorithm": algorithm,
            "error": str(error),
        })


# --------------------------------------------------------
# 3. Final summary
# --------------------------------------------------------

print("\n========== SUMMARY ==========")

print("Total:", len(REGRESSORS))
print("Passed:", len(passed))
print("Failed:", len(failed))

if failed:

    print("\nFAILED ALGORITHMS:")

    for item in failed:
        print(f"\n{item['algorithm']}:")
        print(item["error"])

else:

    print("\nAll regression algorithms passed.")
