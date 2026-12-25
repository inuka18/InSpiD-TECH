import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.task_decomposer import generate_tasks
from nlp.role_recommender import recommend_roles_for_tasks
from nlp.dependency_extractor import extract_dependencies
from nlp.advanced_dependency_analyzer import (
    analyze_advanced_dependencies
)
from nlp.execution_planner import generate_execution_plan


requirements = [
    {
        "requirement_id": "REQ-101",
        "description": "The system shall allow administrators to create employee accounts and assign user roles."
    },
    {
        "requirement_id": "REQ-102",
        "description": "The system shall generate monthly sales reports and display report results."
    },
    {
        "requirement_id": "REQ-103",
        "description": "The system shall allow customers to upload profile pictures and update their personal information."
    },
    {
        "requirement_id": "REQ-104",
        "description": "The system shall send a verification email to customers. After receiving the email, customers must verify their email addresses using the verification link."
    },
    {
        "requirement_id": "REQ-105",
        "description": "The system shall allow managers to approve or reject employee leave requests."
    }
]


for requirement in requirements:

    print("\n" + "=" * 60)
    print("REQUIREMENT:", requirement["requirement_id"])
    print("=" * 60)

    result = generate_tasks(requirement)

    print("\nEXTRACTED NLP ACTIONS")
    for action in result["nlp_analysis"]["actions"]:
        print(action)

    tasks = result["tasks"]

    tasks = recommend_roles_for_tasks(tasks)

    dependency_result = extract_dependencies(tasks)
    version7_result = analyze_advanced_dependencies(
        tasks=dependency_result["tasks"],
        existing_dependencies=dependency_result["dependencies"]
    )
    parent_dependencies = version7_result["all_dependencies"]
    parent_execution_plan = generate_execution_plan(
        subtasks=dependency_result["tasks"],
        dependencies=parent_dependencies,
        completed_task_ids=[]
    )

    print("\nGENERATED TASKS")

    for task in dependency_result["tasks"]:
        print(
            task.get("task_id"),
            "->",
            task.get("task_name")
        )

        print(
            "Recommended roles:",
            task.get("required_roles")
        )

    print("\nSEQUENTIAL DEPENDENCIES")
    for dependency in parent_dependencies:
        print(dependency)

    if not parent_dependencies:
        print("No dependencies detected.")

    print("\nVERSION 7 INFERRED DEPENDENCIES")
    for dependency in version7_result["inferred_dependencies"]:
        print(
            dependency["predecessor"],
            "->",
            dependency["successor"]
        )

    print("\nINDEPENDENT PARENT TASK PAIRS")
    for pair in parent_execution_plan["independent_task_pairs"]:
        print(pair["task_a"], "<->", pair["task_b"])
    if not parent_execution_plan["independent_task_pairs"]:
        print("None")

    print("\nPARENT PARALLEL CANDIDATES (RESOURCE CHECK REQUIRED)")
    for level, task_ids in parent_execution_plan["parallel_candidates"].items():
        print(f"Level {level}: {task_ids}")
    if not parent_execution_plan["parallel_candidates"]:
        print("None")

    print("\nONE VALID PARENT TOPOLOGICAL ORDER (NOT A REQUIRED SEQUENCE)")
    if parent_execution_plan["success"]:
        print(parent_execution_plan["execution_order"])
    else:
        print(parent_execution_plan["validation"])

    print("\nVALIDATION")
    print(version7_result["validation"]["is_valid_dag"])
