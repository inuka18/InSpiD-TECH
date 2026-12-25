import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, f1_score

from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.requirement_classifier import classify_requirement

data = pd.read_csv(
    "requirement-to-task/datasets/Software_Requirement_Agile.csv",
    sep="\t"
)

X_train, X_test, y_train, y_test = train_test_split(
    data["requirement"],
    data["category"],
    test_size=0.20,
    random_state=42,
    stratify=data["category"]
)

ml = RequirementClassifierML()
ml.train(X_train.tolist(), y_train.tolist())

ml_predictions = [
    ml.predict(text)["category"] for text in X_test
]

rule_predictions = [
    classify_requirement(text)["category"] for text in X_test
]

for name, predictions in [
    ("ML", ml_predictions),
    ("Rule-based", rule_predictions)
]:
    print(f"\n{name}")
    print("Accuracy:", accuracy_score(y_test, predictions))
    print("Macro F1:", f1_score(
        y_test, predictions, average="macro"
    ))
