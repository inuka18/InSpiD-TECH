import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

from sklearn.metrics import accuracy_score, f1_score

from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.requirement_classifier import classify_requirement
from nlp.requirement_nlp_analyzer import analyze_requirement_evidence
from nlp.hybrid_requirement_classifier import HybridRequirementClassifier


# Load the same independent evaluation dataset
data = pd.read_csv(
    "requirement-to-task/datasets/requirement_classification_evaluation.csv"
)

# Load trained ML model
ml_model = RequirementClassifierML()
ml_model.load()

# Initialize hybrid classifier
hybrid_model = HybridRequirementClassifier()

actual = data["actual_category"].tolist()

ml_predictions = []
nlp_predictions = []
hybrid_predictions = []

for requirement in data["requirement"]:

    # Model 1: ML only
    ml_result = ml_model.predict(requirement)
    ml_predictions.append(ml_result["category"])

    # Model 2: ML + NLP
    nlp_result = analyze_requirement_evidence(requirement)

    nlp_scores = {
        category: details["match_count"]
        for category, details in nlp_result["category_evidence"].items()
    }

    # Keep ML as the main signal.
    combined = {category: 0.0 for category in nlp_scores}

    combined[ml_result["category"]] += (
        2.0 + ml_result["confidence"]
    )

    for category, score in nlp_scores.items():
        combined[category] += score * 0.75

    non_functional = [
        "security", "performance", "availability",
        "usability", "integration", "data"
    ]

    if any(nlp_scores[c] > 0 for c in non_functional):
        combined["functional"] *= 0.5

    nlp_predictions.append(max(combined, key=combined.get))

    # Model 3: ML + NLP + Rule-Based
    hybrid_result = hybrid_model.classify(requirement)
    hybrid_predictions.append(hybrid_result["final_category"])


# Compare all approaches
results = []

approaches = {
    "ML Only": ml_predictions,
    "ML + NLP": nlp_predictions,
    "ML + NLP + Rule-Based": hybrid_predictions
}

for name, predictions in approaches.items():

    results.append({
        "Approach": name,
        "Accuracy": accuracy_score(actual, predictions),
        "Macro F1": f1_score(
            actual,
            predictions,
            average="macro",
            zero_division=0
        )
    })

comparison = pd.DataFrame(results)

print("\nCLASSIFIER COMPARISON")
print("=" * 55)
print(comparison.to_string(index=False))

# Save results
comparison.to_csv(
    "requirement-to-task/models/hybrid_classifier_comparison.csv",
    index=False
)

print("\nComparison saved successfully.")
