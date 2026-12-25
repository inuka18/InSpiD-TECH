
import pandas as pd

data = pd.read_csv(
    "output/independent_classifier_comparison.csv"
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
    "output/ml_classification_errors.csv",
    index=False
)

print("\nError report saved successfully.")
