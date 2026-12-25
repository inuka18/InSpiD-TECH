import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main


class ParentExecutionIntegrationTests(unittest.TestCase):

    def test_v7_dependencies_drive_parent_execution_plan(self):
        requirement = {
            "requirement_id": "REQ-TEST",
            "description": (
                "The system shall allow administrators to create employee "
                "accounts and assign user roles."
            ),
            "acceptance_criteria": []
        }

        with tempfile.TemporaryDirectory() as output_dir:
            with patch.object(main, "OUTPUT_DIR", Path(output_dir)):
                backlog = main.generate_backlog(requirement)

        parent_dependency = next(
            dependency
            for dependency in backlog["parent_dependencies"]
            if (
                dependency["predecessor"],
                dependency["successor"]
            ) == ("T001", "T002")
        )
        self.assertEqual(parent_dependency["dependency_type"], "FS")
        self.assertEqual(parent_dependency["confidence"], 0.88)

        execution_plan = backlog["parent_execution_plan"]
        self.assertTrue(execution_plan["success"])
        self.assertLess(
            execution_plan["execution_order"].index("T001"),
            execution_plan["execution_order"].index("T002")
        )

    def test_independent_parent_tasks_are_not_shown_as_sequential(self):
        requirement = {
            "requirement_id": "REQ-TEST-INDEPENDENT",
            "description": (
                "The system shall allow customers to upload profile "
                "pictures and update their personal information."
            ),
            "acceptance_criteria": []
        }

        with tempfile.TemporaryDirectory() as output_dir:
            with patch.object(main, "OUTPUT_DIR", Path(output_dir)):
                backlog = main.generate_backlog(requirement)

        execution_plan = backlog["parent_execution_plan"]
        self.assertEqual(backlog["parent_dependencies"], [])
        self.assertEqual(
            execution_plan["independent_task_pairs"],
            [{"task_a": "T001", "task_b": "T002"}]
        )
        self.assertEqual(
            execution_plan["parallel_candidates"],
            {0: ["T001", "T002"]}
        )


if __name__ == "__main__":
    unittest.main()
