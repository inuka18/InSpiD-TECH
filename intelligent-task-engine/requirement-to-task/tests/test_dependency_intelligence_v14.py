import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.dependency_intelligence_v14 import (
    analyze_v14_dependencies,
    infer_dependency,
    validate_graph
)


class TestDependencyIntelligenceV14(unittest.TestCase):

    def setUp(self):

        self.parents = [
            {
                "task_id": "T001",
                "requirement_id": "REQ-301",
                "task_name": "Upload profile pictures"
            }
        ]

        self.subtasks = [
            {
                "task_id": "T001-S01",
                "parent_task_id": "T001",
                "requirement_id": "REQ-301",
                "task_name": "Upload profile pictures",
                "source_action": "upload"
            }
        ]

        self.recommendations = [
            {
                "suggested_subtask_id": "REQ-301-V13-S001",
                "requirement_id": "REQ-301",
                "parent_task_id": "T001",
                "suggested_subtask_name": "Validate uploaded profile pictures",
                "required_action": "validate"
            }
        ]

    def test_upload_before_validation(self):

        result = analyze_v14_dependencies(
            self.parents,
            self.subtasks,
            self.recommendations
        )

        self.assertTrue(result["success"])

        edges = [
            (
                d["predecessor"],
                d["successor"]
            )
            for d in result["inferred_dependencies"]
        ]

        self.assertIn(
            ("T001-S01", "REQ-301-V13-S001"),
            edges
        )

    def test_recommendation_is_linked_to_parent(self):

        result = analyze_v14_dependencies(
            self.parents,
            self.subtasks,
            self.recommendations
        )

        self.assertEqual(
            result["linked_recommendations"][0]["parent_task_id"],
            "T001"
        )

    def test_missing_parent_is_sent_for_review(self):

        recommendation = dict(self.recommendations[0])
        recommendation.pop("parent_task_id")
        recommendation["requirement_id"] = "REQ-UNKNOWN"

        result = analyze_v14_dependencies(
            self.parents,
            [],
            [recommendation]
        )

        self.assertEqual(
            len(result["unlinked_recommendations"]),
            0
        )

        self.assertEqual(
            len(result["recommendations_requiring_review"]),
            1
        )

        self.assertEqual(
            result["recommendations_requiring_review"][0]["review_type"],
            "missing_parent"
        )

    def test_unrelated_tasks_are_not_connected(self):

        tasks = [
            {
                "task_id": "A",
                "task_name": "Upload profile pictures",
                "source_action": "upload"
            },
            {
                "task_id": "B",
                "task_name": "Update personal information",
                "source_action": "update"
            }
        ]

        candidate = infer_dependency(
            tasks[0],
            tasks[1]
        )

        self.assertIsNone(candidate)

    def test_cycle_is_detected(self):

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

        result = validate_graph(
            tasks,
            dependencies
        )

        self.assertFalse(result["is_valid_dag"])
        self.assertTrue(result["circular_dependencies"])

    def test_invalid_reference_is_detected(self):

        tasks = [
            {"task_id": "A"},
            {"task_id": "B"}
        ]

        dependencies = [
            {"predecessor": "A", "successor": "INVALID"}
        ]

        result = validate_graph(
            tasks,
            dependencies
        )

        self.assertFalse(result["is_valid_dag"])
        self.assertTrue(result["invalid_dependencies"])

    def test_existing_dependencies_are_preserved(self):

        existing = [
            {
                "predecessor": "T001-S01",
                "successor": "T001-S02",
                "dependency_type": "FS"
            }
        ]

        subtasks = self.subtasks + [
            {
                "task_id": "T001-S02",
                "parent_task_id": "T001",
                "requirement_id": "REQ-301",
                "task_name": "Store uploaded profile pictures",
                "source_action": "store"
            }
        ]

        result = analyze_v14_dependencies(
            self.parents,
            subtasks,
            self.recommendations,
            existing_dependencies=existing
        )

        self.assertIn(
            existing[0],
            result["all_dependencies"]
        )

    def test_duplicate_dependency_is_detected(self):

        tasks = [
            {"task_id": "A"},
            {"task_id": "B"}
        ]

        dependencies = [
            {"predecessor": "A", "successor": "B"},
            {"predecessor": "A", "successor": "B"}
        ]

        result = validate_graph(
            tasks,
            dependencies
        )

        self.assertTrue(result["duplicate_dependencies"])


if __name__ == "__main__":
    unittest.main()
