import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

from nlp.requirement_classifier_ml import RequirementClassifierML

model = RequirementClassifierML()
model.load()

examples = [
    "The application shall encrypt customer passwords.",
    "The dashboard must load within two seconds.",
    "Users shall reset their forgotten passwords.",
    "The platform shall synchronize records with an external API.",
    "The service must recover automatically after server failure."
]

for text in examples:
    result = model.predict(text)

    print("\nRequirement:", text)
    print("Prediction:", result["category"])
    print("Confidence:", round(result["confidence"], 4))
