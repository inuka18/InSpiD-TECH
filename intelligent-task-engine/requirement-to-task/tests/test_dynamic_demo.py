import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.dynamic_task_generator import generate_dynamic_tasks


requirements = [

    {
        "requirement_id": "REQ-101",
        "description": (
            "The system shall allow administrators "
            "to create employee accounts."
        ),
        "acceptance_criteria": [
            "Administrators can enter employee details.",
            "The system validates the information.",
            "The account is saved successfully."
        ],
        "priority": "High"
    },

    {
        "requirement_id": "REQ-202",
        "description": (
        "The system shall process online payments."
        ),
        "acceptance_criteria": [
            "Customers can submit payment details.",
            "The system verifies payment results."
        ],
        "priority": "High"
    },

    {
        "requirement_id": "REQ-203",
        "description": (
            "Customers can upload profile pictures."
        ),
        "acceptance_criteria": [
            "The system validates image size.",
            "The uploaded image is displayed."
        ],
        "priority": "Medium"
    },

    {
        "requirement_id": "REQ-204",
        "description": (
            "The system shall generate monthly sales reports "
            "and display report results."
        ),
        "acceptance_criteria": [
            "The report is generated successfully.",
            "Users can view the report."
        ],
        "priority": "High"
    }
]


for requirement in requirements:

    result = generate_dynamic_tasks(requirement)

    print("\n" + "=" * 65)
    print("REQUIREMENT:", result["requirement_id"])
    print("CONTEXT:", result["context_analysis"]["primary_context"])
    print("GENERATED TASK COUNT:", result["generated_task_count"])

    for task in result["generated_tasks"]:

        print("\nPARENT TASK:", task["task_id"])
        print("NAME:", task["task_name"])
        print("ROLES:", task["required_roles"])
        print("ACCEPTANCE CRITERIA:", task["acceptance_criteria"])

        for subtask in task["subtasks"]:

            print(
                "  ",
                subtask["subtask_id"],
                "-",
                subtask["subtask_name"]
            )

            print(
                "     Depends on:",
                subtask["depends_on"]
            )
