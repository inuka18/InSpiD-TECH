import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.role_recommender import recommend_roles_for_tasks


sample_tasks = [
    {
        "task_id": "TASK-001",
        "task_name": "Develop backend API",
        "description": "Implement API for employee registration",
        "source_action": "create"
    },
    {
        "task_id": "TASK-002",
        "task_name": "Design employee registration page",
        "description": "Create the user interface layout",
        "source_action": "design"
    },
    {
        "task_id": "TASK-003",
        "task_name": "Store employee details",
        "description": "Save employee records in the database",
        "source_action": "store"
    },
    {
        "task_id": "TASK-004",
        "task_name": "Test employee registration",
        "description": "Verify registration functionality",
        "source_action": "test"
    }
]


results = recommend_roles_for_tasks(sample_tasks)

for task in results:

    print("\nTask:", task["task_name"])

    print(
        "Recommended Roles:",
        task["required_roles"]
    )

    print(
        "Explanation:",
        task["role_recommendation"]["explanation"]
    )
