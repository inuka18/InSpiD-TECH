import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.context_aware_decomposer import (
    decompose_task_contextually,
    decompose_tasks_contextually
)


sample_tasks = [

    # Test 1: Image upload
    {
        "task_id": "T001",
        "requirement_id": "REQ-201",
        "task_name": "Implement profile pictures upload functionality",
        "description": "Implement the functionality to upload profile pictures.",
        "source_action": "upload",
        "priority": "High"
    },

    # Test 2: PDF document upload
    {
        "task_id": "T002",
        "requirement_id": "REQ-202",
        "task_name": "Implement PDF documents upload functionality",
        "description": "Implement the functionality to upload PDF documents.",
        "source_action": "upload",
        "priority": "Medium"
    },

    # Test 3: Employee account creation
    {
        "task_id": "T003",
        "requirement_id": "REQ-203",
        "task_name": "Develop employee accounts creation functionality",
        "description": "Implement the functionality to create employee accounts.",
        "source_action": "create",
        "priority": "High"
    },

    # Test 4: Personal information update
    {
        "task_id": "T004",
        "requirement_id": "REQ-204",
        "task_name": "Develop personal information update functionality",
        "description": "Implement the functionality to update personal information.",
        "source_action": "update",
        "priority": "Medium"
    }

]


class ContextAwareDecomposerTests(unittest.TestCase):

    def test_task_context_prevents_duplicate_personal_information(self):
        task = {
            "task_id": "T002",
            "task_name": "Develop personal information update functionality",
            "description": (
                "Implement the functionality to update personal information."
            ),
            "source_sentence": (
                "The system shall allow customers to upload profile pictures "
                "and update their personal information."
            ),
            "source_action": "update"
        }

        subtasks = decompose_task_contextually(task)

        self.assertIn(
            "Update personal information",
            [subtask["task_name"] for subtask in subtasks]
        )
        self.assertNotIn(
            "Update personal information information",
            [subtask["task_name"] for subtask in subtasks]
        )
        self.assertTrue(all(
            subtask["identified_context"] == "personal_information"
            for subtask in subtasks
        ))


if __name__ == "__main__":

    results = decompose_tasks_contextually(sample_tasks)

    print("\nCONTEXT-AWARE SUBTASK DECOMPOSITION")
    print("=" * 80)

    for subtask in results:

        print(
            f'\n{subtask["task_id"]} '
            f'-> {subtask["task_name"]}'
        )

        print(
            "Parent Task:",
            subtask["parent_task_id"]
        )

        print(
            "Context:",
            subtask["identified_context"]
        )

        print(
            "Recommended Role:",
            subtask["required_roles"]
        )

    print("\n" + "=" * 80)
    print("TOTAL GENERATED SUBTASKS:", len(results))
