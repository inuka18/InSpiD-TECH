import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.context_analyzer import analyze_requirement_context


requirements = [

    {
        "requirement_id": "REQ-101",
        "description": "The system shall allow administrators to create employee accounts and assign user roles.",
        "acceptance_criteria": [
            "Administrators can enter employee details",
            "The system validates employee information"
        ]
    },

    {
        "requirement_id": "REQ-102",
        "description": "The system shall generate monthly sales reports and display report results.",
        "acceptance_criteria": [
            "Users can view monthly reports",
            "Reports must display accurate sales information"
        ]
    },

    {
        "requirement_id": "REQ-103",
        "description": "The system shall allow customers to upload profile pictures and update their personal information.",
        "acceptance_criteria": [
            "Customers can upload images",
            "The system validates image size"
        ]
    },

    {
        "requirement_id": "REQ-104",
        "description": "The system shall send verification emails to customers.",
        "acceptance_criteria": [
            "Customers receive a verification email",
            "Customers can verify their email addresses"
        ]
    },

    {
        "requirement_id": "REQ-105",
        "description": "The system shall allow managers to approve or reject employee leave requests.",
        "acceptance_criteria": [
            "Managers can review leave requests",
            "Managers can approve or reject requests"
        ]
    }
]


for requirement in requirements:

    result = analyze_requirement_context(requirement)

    print("\n" + "=" * 60)

    print("REQUIREMENT:", result["requirement_id"])

    print("MAIN CATEGORY:",
          result["classification"]["category"])

    print("SUBCATEGORY:",
          result["classification"]["subcategory"])

    print("PRIMARY CONTEXT:",
          result["context_analysis"]["primary_context"])

    print("ALL CONTEXTS:",
          result["context_analysis"]["all_contexts"])

    print("ACTIONS:")

    for action in result["action_analysis"]:

        print(
            action["action"],
            "->",
            action["objects"]
        )

    print("ACCEPTANCE CRITERIA:",
          len(result["acceptance_criteria_analysis"]))
