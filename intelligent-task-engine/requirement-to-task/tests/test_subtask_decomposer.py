import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.subtask_decomposer import decompose_tasks


sample_tasks = [

    {
        "task_id": "T001",
        "requirement_id": "REQ-103",
        "task_name": "Implement profile pictures upload functionality",
        "description": "Implement the functionality to upload profile pictures.",
        "source_action": "upload",
        "required_roles": ["Backend Developer"],
        "priority": "Medium"
    },

    {
        "task_id": "T002",
        "requirement_id": "REQ-103",
        "task_name": "Develop personal information update functionality",
        "description": "Implement the functionality to update personal information.",
        "source_action": "update",
        "required_roles": ["Backend Developer"],
        "priority": "Medium"
    },

    {
        "task_id": "T003",
        "requirement_id": "REQ-101",
        "task_name": "Develop employee accounts creation functionality",
        "description": "Implement the functionality to create employee accounts.",
        "source_action": "create",
        "required_roles": ["Backend Developer"],
        "priority": "High"
    }

]


if __name__ == "__main__":

    results = decompose_tasks(sample_tasks)

    print("\nGENERATED SUBTASKS")
    print("=" * 70)

    for subtask in results:

        print(
            f'\n{ subtask["task_id"] } '
            f'-> { subtask["task_name"] }'
        )

        print(
            "Parent Task:",
            subtask["parent_task_id"]
        )

        print(
            "Recommended Role:",
            subtask["required_roles"]
        )

    print("\nTOTAL SUBTASKS:", len(results))
