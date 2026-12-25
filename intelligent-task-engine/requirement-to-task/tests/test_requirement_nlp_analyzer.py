import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.requirement_nlp_analyzer import analyze_requirement_evidence


requirements = [
    "The system shall restart automatically after a server failure.",
    "The dashboard shall display reports within two seconds.",
    "The system shall encrypt customer passwords.",
    "The application shall synchronize records with an external API."
]

for requirement in requirements:

    result = analyze_requirement_evidence(requirement)

    print("\nRequirement:", requirement)
    print("Actions:", result["actions"])
    print("Noun phrases:", result["noun_phrases"])

    print("Category evidence:")

    for category, evidence in result["category_evidence"].items():

        if evidence["matched_keywords"]:
            print(
                category,
                "->",
                evidence["matched_keywords"]
            )
