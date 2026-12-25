import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.execution_planner import (
    build_execution_graph,
    generate_execution_plan,
    identify_blocked_tasks
)


class IdentifyBlockedTasksTests(unittest.TestCase):

    def setUp(self):
        self.graph = build_execution_graph(
            [
                {"task_id": "T001-S02"},
                {"task_id": "T002-S01"}
            ],
            [
                {
                    "predecessor": "T001-S02",
                    "successor": "T002-S01"
                }
            ]
        )

    def test_rejects_completed_task_with_unfinished_predecessor(self):

        with self.assertRaisesRegex(
            ValueError,
            r"unfinished: \['T001-S02'\]"
        ):
            identify_blocked_tasks(
                self.graph,
                completed_task_ids=["T002-S01"]
            )

    def test_accepts_completed_task_when_predecessors_are_completed(self):

        result = identify_blocked_tasks(
            self.graph,
            completed_task_ids=["T001-S02", "T002-S01"]
        )

        self.assertEqual(result["ready_tasks"], [])
        self.assertEqual(result["blocked_tasks"], [])

    def test_distinguishes_dependencies_independence_and_parallel_candidates(self):
        tasks = [
            {"task_id": "T001"},
            {"task_id": "T002"},
            {"task_id": "T003"}
        ]
        dependencies = [
            {"predecessor": "T001", "successor": "T002"}
        ]

        result = generate_execution_plan(tasks, dependencies)

        self.assertEqual(
            result["sequential_dependencies"],
            dependencies
        )
        self.assertEqual(
            result["independent_task_pairs"],
            [
                {"task_a": "T001", "task_b": "T003"},
                {"task_a": "T002", "task_b": "T003"}
            ]
        )
        self.assertEqual(
            result["parallel_candidates"],
            {0: ["T001", "T003"]}
        )
        self.assertLess(
            result["execution_order"].index("T001"),
            result["execution_order"].index("T002")
        )

    def test_newly_ready_tasks_exclude_tasks_that_were_already_ready(self):
        tasks = [
            {"task_id": "T001-S01"},
            {"task_id": "T001-S02"},
            {"task_id": "T001-S03"}
        ]
        dependencies = [
            {
                "predecessor": "T001-S01",
                "successor": "T001-S03"
            }
        ]

        result = generate_execution_plan(
            tasks,
            dependencies,
            completed_task_ids=["T001-S01"]
        )
        status = result["execution_status"]

        self.assertEqual(
            status["previously_ready_tasks"],
            ["T001-S01", "T001-S02"]
        )
        self.assertEqual(
            status["newly_ready_tasks"],
            ["T001-S03"]
        )
        self.assertEqual(
            status["currently_ready_tasks"],
            ["T001-S02", "T001-S03"]
        )
        self.assertEqual(status["ready_tasks"], status["currently_ready_tasks"])
        self.assertEqual(status["blocked_tasks"], [])

        next_result = generate_execution_plan(
            tasks,
            dependencies,
            completed_task_ids=["T001-S01", "T001-S02"],
            previous_completed_task_ids=["T001-S01"]
        )
        next_status = next_result["execution_status"]

        self.assertEqual(
            next_status["previously_ready_tasks"],
            ["T001-S02", "T001-S03"]
        )
        self.assertEqual(next_status["newly_ready_tasks"], [])
        self.assertEqual(
            next_status["currently_ready_tasks"],
            ["T001-S03"]
        )


if __name__ == "__main__":
    unittest.main()
