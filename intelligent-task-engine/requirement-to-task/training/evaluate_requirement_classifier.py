import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    classification_report,
    confusion_matrix
)

from nlp.requirement_classifier_ml import RequirementClassifierML


# Load independent evaluation dataset
data = pd.read_csv(
    "requirement-to-task/datasets/requirement_classification_evaluation.csv"
)

# Load existing trained model
model = RequirementClassifierML()
model.load()

# Generate predictions
predictions = [
    model.predict(text)["category"]
    for text in data["requirement"]
]

actual = data["actual_category"]

# Evaluation metrics
print("\nINDEPENDENT EVALUATION RESULTS")
print("=" * 40)

print("Total records:", len(data))
print("Accuracy:", round(accuracy_score(actual, predictions), 4))

print(
    "Macro F1:",
    round(f1_score(actual, predictions, average="macro"), 4)
)

print("\nCLASSIFICATION REPORT")
print(classification_report(actual, predictions, zero_division=0))

print("\nCONFUSION MATRIX")
print(confusion_matrix(
    actual,
    predictions,
    labels=sorted(data["actual_category"].unique())
))

# Save detailed predictions
data["predicted_category"] = predictions
data["correct"] = data["actual_category"] == data["predicted_category"]

data.to_csv(
    "requirement-to-task/models/requirement_classifier_evaluation_results.csv",
    index=False
)

print("\nDetailed results saved successfully.")
