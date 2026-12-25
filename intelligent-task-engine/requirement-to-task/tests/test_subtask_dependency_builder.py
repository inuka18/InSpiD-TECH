import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.context_aware_decomposer import (
    decompose_tasks_contextually
)

from nlp.subtask_dependency_builder import (
    build_subtask_dependency_result
)


sample_tasks = [
    {
        "task_id": "T001",
        "requirement_id": "REQ-201",
        "task_name": "Upload profile pictures",
        "description": "Implement profile picture upload functionality.",
        "source_action": "upload",
        "required_roles": ["Backend Developer"],
        "priority": "High",
        "status": "To Do"
    },
    {
        "task_id": "T002",
        "requirement_id": "REQ-202",
        "task_name": "Upload PDF documents",
        "description": "Implement PDF document upload functionality.",
        "source_action": "upload",
        "required_roles": ["Backend Developer"],
        "priority": "High",
        "status": "To Do"
    },
    {
        "task_id": "T003",
        "requirement_id": "REQ-203",
        "task_name": "Create employee accounts",
        "description": "Implement employee account creation functionality.",
        "source_action": "create",
        "required_roles": ["Backend Developer"],
        "priority": "High",
        "status": "To Do"
    },
    {
        "task_id": "T004",
        "requirement_id": "REQ-204",
        "task_name": "Update personal information",
        "description": "Implement personal information update functionality.",
        "source_action": "update",
        "required_roles": ["Backend Developer"],
        "priority": "Medium",
        "status": "To Do"
    }
]


# Step 1: Generate context-aware subtasks.
subtask_result = decompose_tasks_contextually(sample_tasks)

# Adjust this line if your Version 3 function returns
# a dictionary instead of a list.
subtasks = subtask_result

# Step 2: Generate and validate subtask dependencies.
result = build_subtask_dependency_result(subtasks)


print("\n" + "=" * 60)
print("GENERATED SUBTASK DEPENDENCIES")
print("=" * 60)

for dependency in result["dependencies"]:
    print(
        dependency["predecessor"],
        "->",
        dependency["successor"],
        "|",
        dependency["dependency_type"],
        "|",
        dependency["reason"]
    )


print("\n" + "=" * 60)
print("PARENT TASK VALIDATION")
print("=" * 60)

for parent in result["parent_results"]:

    print("\nParent:", parent["parent_task_id"])

    print("Valid DAG:", parent["is_valid_dag"])

    print(
        "Circular dependencies:",
        parent["circular_dependencies"]
    )

    print(
        "Parallel candidates:",
        parent["parallel_candidates"]
    )
