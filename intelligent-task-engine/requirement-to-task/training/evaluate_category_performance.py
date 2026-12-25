import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

from sklearn.metrics import classification_report

from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.requirement_classifier import classify_requirement
from nlp.requirement_nlp_analyzer import analyze_requirement_evidence
from nlp.hybrid_requirement_classifier import HybridRequirementClassifier


# Load evaluation dataset
data = pd.read_csv(
    "requirement-to-task/datasets/requirement_classification_evaluation.csv"
)

categories = sorted(data["actual_category"].unique())
actual = data["actual_category"].tolist()

# Load models
ml_model = RequirementClassifierML()
ml_model.load()

hybrid_model = HybridRequirementClassifier()

ml_predictions = []
nlp_predictions = []
hybrid_predictions = []

for requirement in data["requirement"]:

    # ML-only
    ml_result = ml_model.predict(requirement)
    ml_predictions.append(ml_result["category"])

    # ML + NLP
    nlp_result = analyze_requirement_evidence(requirement)

    scores = {
        category: 0.0
        for category in nlp_result["category_evidence"]
    }

    scores[ml_result["category"]] += (
        2.0 + ml_result["confidence"]
    )

    for category, details in nlp_result["category_evidence"].items():
        scores[category] += details["match_count"] * 0.75

    non_functional = [
        "security", "performance", "availability",
        "usability", "integration", "data"
    ]

    if any(scores[c] > 0 for c in non_functional):
        scores["functional"] *= 0.5

    nlp_predictions.append(max(scores, key=scores.get))

    # ML + NLP + Rules
    hybrid_result = hybrid_model.classify(requirement)
    hybrid_predictions.append(hybrid_result["final_category"])


approaches = {
    "ML Only": ml_predictions,
    "ML + NLP": nlp_predictions,
    "ML + NLP + Rules": hybrid_predictions
}

rows = []

for name, predictions in approaches.items():

    report = classification_report(
        actual,
        predictions,
        labels=categories,
        output_dict=True,
        zero_division=0
    )

    for category in categories:
        rows.append({
            "Approach": name,
            "Category": category,
            "Precision": report[category]["precision"],
            "Recall": report[category]["recall"],
            "F1": report[category]["f1-score"],
            "Support": report[category]["support"]
        })


results = pd.DataFrame(rows)

print("\nCATEGORY-LEVEL PERFORMANCE")
print("=" * 65)

for name in approaches:
    print(f"\n{name}")

    print(
        results[results["Approach"] == name][
            ["Category", "Precision", "Recall", "F1", "Support"]
        ].round(3).to_string(index=False)
    )

results.to_csv(
    "requirement-to-task/models/category_performance_comparison.csv",
    index=False
)

print("\nResults saved to requirement-to-task/models/category_performance_comparison.csv")
