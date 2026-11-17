
from unittest import result

import numpy as np
import pandas as pd

from machineLearning.supervised.classification import CLASSIFIERS
from machineLearning.supervised.trainer import train_supervised


# Create a learnable classification dataset.
np.random.seed(42)

rows = 120

age = np.random.randint(18, 65, rows)
experience = np.random.randint(0, 35, rows)
income = np.random.randint(20000, 120000, rows)

purchased = (
    (age > 35) & (income > 60000)
).astype(int)

df = pd.DataFrame({
    "age": age,
    "experience": experience,
    "income": income,
    "purchased": purchased,
})

passed = []
failed = []

print(f"\nTotal classifiers: {len(CLASSIFIERS)}")

for algorithm in CLASSIFIERS:

    print(f"\nTesting: {algorithm}")

    try:
        result = train_supervised(
              data=df,
              target_column="purchased",
              task="classification",
              algorithm=algorithm,
              test_size=0.2,
          )

        metrics = result["metrics"]

        print("Accuracy:", metrics["accuracy"])
        print("Balanced accuracy:", metrics["balanced_accuracy"])
        print("F1 weighted:", metrics["f1_weighted"])
        print("MCC:", metrics["mcc"])
        print("ROC-AUC:", metrics["roc_auc"])
        print("Log loss:", metrics["log_loss"])

        passed.append(algorithm)

    except Exception as error:
        failed.append({
            "algorithm": algorithm,
            "error": str(error),
        })

print("\n========== SUMMARY ==========")
print("Total:", len(CLASSIFIERS))
print("Passed:", len(passed))
print("Failed:", len(failed))

if failed:
    print("\nFAILED ALGORITHMS:")
    for item in failed:
        print(f"{item['algorithm']}: {item['error']}")
else:
    print("\nAll classification algorithms passed.")
