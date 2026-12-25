import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.preprocessing import analyze_requirement


test_requirements = [
    (
        "The system shall allow administrators to create "
        "employee accounts and assign user roles."
    ),
    (
        "The system must validate employee information "
        "and store employee details in the database."
    ),
    (
        "Employee details must be stored in the database."
    ),
    (
        "The system shall generate monthly sales reports "
        "and display report results."
    ),
    (
        "The system shall send email notifications "
        "to customers."
    )
]


for index, requirement in enumerate(
    test_requirements, start=1
):

    print("\n" + "=" * 60)
    print(f"TEST REQUIREMENT {index}")
    print("=" * 60)

    print("INPUT:")
    print(requirement)

    result = analyze_requirement(requirement)

    print("\nNOUN PHRASES:")

    for phrase in result["noun_phrases"]:
        print("-", phrase)

    print("\nEXTRACTED ACTIONS:")

    for action in result["actions"]:
        print("Action:", action["action"])
        print("Objects:", action["objects"])
        print("Passive:", action["is_passive"])
        print("Sentence:", action["sentence"])
        print("-" * 30)

from nlp.preprocessing import debug_requirement

test_sentences = [
    "The system must validate employee information and store employee details in the database.",
    "The system shall generate monthly sales reports and display report results."
]

for sentence in test_sentences:
    print("\nINPUT:", sentence)
    debug_requirement(sentence)
