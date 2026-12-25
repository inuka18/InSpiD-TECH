import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

data = pd.read_csv(
    "requirement-to-task/models/independent_classifier_comparison.csv"
)

# Find ML classification errors
errors = data[
    data["actual_category"] != data["ml_prediction"]
].copy()

print("\nML CLASSIFICATION ERROR ANALYSIS")
print("=" * 40)

print("Total requirements:", len(data))
print("Correct predictions:", len(data) - len(errors))
print("Incorrect predictions:", len(errors))

print("\nMOST COMMON CLASSIFICATION ERRORS")

error_summary = (
    errors.groupby(["actual_category", "ml_prediction"])
    .size()
    .reset_index(name="count")
    .sort_values("count", ascending=False)
)

print(error_summary.to_string(index=False))

print("\nINCORRECT REQUIREMENTS")

for _, row in errors.iterrows():
    print("\nRequirement:", row["requirement"])
    print("Actual:", row["actual_category"])
    print("Predicted:", row["ml_prediction"])

errors.to_csv(
    "requirement-to-task/models/ml_classification_errors.csv",
    index=False
)

print("\nError report saved successfully.")
