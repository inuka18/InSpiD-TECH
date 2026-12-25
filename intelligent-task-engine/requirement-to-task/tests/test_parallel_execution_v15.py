import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.parallel_execution_v15 import (
    analyze_parallel_execution_v15
)


class TestParallelExecutionV15(unittest.TestCase):

    def setUp(self):

        self.tasks = [
            {
                "task_id": "A",
                "task_name": "Develop registration API",
                "required_roles": ["Backend Developer"],
                "status": "todo"
            },
            {
                "task_id": "B",
                "task_name": "Design registration UI",
                "required_roles": ["Frontend Developer"],
                "status": "todo"
            },
            {
                "task_id": "C",
                "task_name": "Integrate registration",
                "required_roles": ["Backend Developer"],
                "status": "todo"
            }
        ]

        self.dependencies = [
            {
                "predecessor": "A",
                "successor": "C",
                "dependency_type": "FS"
            },
            {
                "predecessor": "B",
                "successor": "C",
                "dependency_type": "FS"
            }
        ]

    def test_execution_levels(self):

        result = analyze_parallel_execution_v15(
            self.tasks,
            self.dependencies
        )

        self.assertTrue(result["success"])

        self.assertEqual(
            result["execution_levels"][0]["tasks"][0]["task_id"],
            "A"
        )

        self.assertEqual(
            result["execution_levels"][0]["tasks"][1]["task_id"],
            "B"
        )

        self.assertEqual(
            result["execution_levels"][1]["tasks"][0]["task_id"],
            "C"
        )

    def test_independent_tasks_can_start_together(self):

        result = analyze_parallel_execution_v15(
            self.tasks,
            self.dependencies
        )

        self.assertIn("A", result["ready_tasks"])
        self.assertIn("B", result["ready_tasks"])

        self.assertIn(
            ["A", "B"],
            result["dependency_independent_pairs"]
        )

    def test_dependent_task_is_blocked(self):

        result = analyze_parallel_execution_v15(
            self.tasks,
            self.dependencies
        )

        blocked_ids = [
            item["task_id"]
            for item in result["blocked_tasks"]
        ]

        self.assertIn("C", blocked_ids)

    def test_completed_predecessor_unlocks_task(self):

        tasks = [dict(task) for task in self.tasks]

        tasks[0]["status"] = "completed"
        tasks[1]["status"] = "completed"

        result = analyze_parallel_execution_v15(
            tasks,
            self.dependencies
        )

        self.assertIn("C", result["ready_tasks"])
        self.assertEqual(result["blocked_tasks"], [])

    def test_resource_capacity_splits_parallel_groups(self):

        tasks = [
            {
                "task_id": "A",
                "required_roles": ["Backend Developer"]
            },
            {
                "task_id": "B",
                "required_roles": ["Backend Developer"]
            },
            {
                "task_id": "C",
                "required_roles": ["Frontend Developer"]
            }
        ]

        result = analyze_parallel_execution_v15(
            tasks,
            [],
            resource_capacity={
                "Backend Developer": 1,
                "Frontend Developer": 1
            }
        )

        groups = result["resource_feasible_parallel_groups"]

        self.assertEqual(len(groups), 2)

        self.assertEqual(
            set(groups[0]["task_ids"]),
            {"A", "C"}
        )

        self.assertEqual(
            groups[1]["task_ids"],
            ["B"]
        )

    def test_task_exceeding_capacity_is_flagged(self):

        tasks = [
            {
                "task_id": "A",
                "resource_requirements": {
                    "Backend Developer": 2
                }
            }
        ]

        result = analyze_parallel_execution_v15(
            tasks,
            [],
            resource_capacity={
                "Backend Developer": 1
            }
        )

        self.assertEqual(
            len(result["resource_conflicts"]),
            1
        )

        self.assertEqual(
            len(result["resource_blocked_tasks"]),
            1
        )

    def test_resource_evaluation_not_claimed_without_capacity(self):

        result = analyze_parallel_execution_v15(
            self.tasks,
            self.dependencies
        )

        self.assertEqual(
            result["resource_evaluation"],
            "not_provided"
        )

        self.assertEqual(
            result["resource_feasible_parallel_groups"],
            []
        )

    def test_invalid_dependency_reference(self):

        result = analyze_parallel_execution_v15(
            self.tasks,
            [
                {
                    "predecessor": "A",
                    "successor": "UNKNOWN"
                }
            ]
        )

        self.assertFalse(result["success"])

        self.assertTrue(
            result["validation"]["invalid_dependencies"]
        )

    def test_circular_dependency_is_rejected(self):

        tasks = [
            {"task_id": "A"},
            {"task_id": "B"},
            {"task_id": "C"}
        ]

        dependencies = [
            {"predecessor": "A", "successor": "B"},
            {"predecessor": "B", "successor": "C"},
            {"predecessor": "C", "successor": "A"}
        ]

        result = analyze_parallel_execution_v15(
            tasks,
            dependencies
        )

        self.assertFalse(result["success"])
        self.assertTrue(
            result["validation"]["circular_dependencies"]
        )

    def test_completed_task_with_unfinished_predecessor_is_flagged(self):

        tasks = [
            {
                "task_id": "A",
                "status": "todo"
            },
            {
                "task_id": "B",
                "status": "completed"
            }
        ]

        dependencies = [
            {
                "predecessor": "A",
                "successor": "B"
            }
        ]

        result = analyze_parallel_execution_v15(
            tasks,
            dependencies
        )

        self.assertFalse(result["success"])
        self.assertTrue(result["state_errors"])


if __name__ == "__main__":
    unittest.main()
