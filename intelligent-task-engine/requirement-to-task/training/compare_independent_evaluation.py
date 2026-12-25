import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

from sklearn.metrics import accuracy_score, f1_score

from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.requirement_classifier import classify_requirement


data = pd.read_csv(
    "requirement-to-task/datasets/requirement_classification_evaluation.csv"
)

model = RequirementClassifierML()
model.load()

actual = data["actual_category"]

ml_predictions = [
    model.predict(text)["category"]
    for text in data["requirement"]
]

rule_predictions = [
    classify_requirement(text)["category"]
    for text in data["requirement"]
]

print("\nINDEPENDENT CLASSIFIER COMPARISON")
print("=" * 45)

for name, predictions in [
    ("ML Classifier", ml_predictions),
    ("Rule-Based Classifier", rule_predictions)
]:

    print(f"\n{name}")

    print(
        "Accuracy:",
        round(accuracy_score(actual, predictions), 4)
    )

    print(
        "Macro F1:",
        round(f1_score(
            actual,
            predictions,
            labels=sorted(actual.unique()),
            average="macro",
            zero_division=0
        ), 4)
    )

data["ml_prediction"] = ml_predictions
data["rule_prediction"] = rule_predictions

data.to_csv(
    "requirement-to-task/models/independent_classifier_comparison.csv",
    index=False
)

print("\nComparison results saved.")
