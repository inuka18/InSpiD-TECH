import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

from nlp.hybrid_requirement_classifier import HybridRequirementClassifier

classifier = HybridRequirementClassifier()

examples = [
    "The application shall encrypt customer passwords.",
    "The dashboard must load within two seconds.",
    "Users shall reset their forgotten passwords.",
    "The platform shall synchronize records with an external API.",
    "The service must recover automatically after server failure."
]

for requirement in examples:
    result = classifier.classify(requirement)

    print("\nRequirement:", result["requirement"])
    print("ML Category:", result["ml_category"])
    print("Rule Category:", result["rule_category"])
    print("Agreement Status:", result["agreement_status"])
    print("Confidence:", round(result["ml_confidence"], 4))
    print("Review Status:", result["review_status"])
    print("Final Category:", result["final_category"])
    print("Suggested Category:", result["suggested_category"])
