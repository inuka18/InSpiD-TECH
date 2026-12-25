import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.hybrid_requirement_classifier import HybridRequirementClassifier

data = pd.read_csv(
    "requirement-to-task/datasets/requirement_classification_evaluation.csv"
)

ml_model = RequirementClassifierML()
ml_model.load()

hybrid_model = HybridRequirementClassifier()

data["ml_prediction"] = [
    ml_model.predict(text)["category"]
    for text in data["requirement"]
]

data["hybrid_prediction"] = [
    hybrid_model.classify(text)["final_category"]
    for text in data["requirement"]
]

data["ml_correct"] = (
    data["ml_prediction"] == data["actual_category"]
)

data["hybrid_correct"] = (
    data["hybrid_prediction"] == data["actual_category"]
)

improved = data[
    (~data["ml_correct"]) & data["hybrid_correct"]
]

regressed = data[
    data["ml_correct"] & (~data["hybrid_correct"])
]

print("\nHYBRID IMPROVEMENTS")
print("=" * 50)
print("Corrected by hybrid:", len(improved))

print("\nHYBRID REGRESSIONS")
print("=" * 50)
print("Made incorrect by hybrid:", len(regressed))

print("\nCORRECTED REQUIREMENTS")
print(improved[
    ["requirement", "actual_category", "ml_prediction", "hybrid_prediction"]
].to_string(index=False))

print("\nREGRESSED REQUIREMENTS")
print(regressed[
    ["requirement", "actual_category", "ml_prediction", "hybrid_prediction"]
].to_string(index=False))
