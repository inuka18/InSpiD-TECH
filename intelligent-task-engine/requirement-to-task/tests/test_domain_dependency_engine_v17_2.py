import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.domain_dependency_engine_v17_2 import (
    infer_domain_dependencies,
    validate_dependency_dag,
)


class TestDomainDependencyEngineV172(unittest.TestCase):

    def setUp(self):
        self.tasks = [
            {
                "task_id": "T001",
                "canonical_action": "create",
                "objects": ["user account"],
                "name": "Create user account",
            },
            {
                "task_id": "T002",
                "canonical_action": "assign",
                "objects": ["user account"],
                "name": "Assign user role",
            },
            {
                "task_id": "T003",
                "canonical_action": "generate",
                "objects": ["sales report"],
                "name": "Generate sales report",
            },
        ]

    def test_domain_dependency_is_inferred(self):
        result = infer_domain_dependencies(
            self.tasks,
            domain_id="generic",
        )

        pairs = {
            (
                item["predecessor"],
                item["successor"],
            )
            for item in result["dependencies"]
        }

        self.assertIn(("T001", "T002"), pairs)

    def test_unrelated_task_does_not_receive_dependency(self):
        result = infer_domain_dependencies(
            self.tasks,
            domain_id="generic",
        )

        pairs = {
            (
                item["predecessor"],
                item["successor"],
            )
            for item in result["dependencies"]
        }

        self.assertNotIn(("T001", "T003"), pairs)

    def test_existing_dependencies_are_preserved(self):
        existing = [{
            "predecessor": "T002",
            "successor": "T003",
            "dependency_type": "FS",
            "confidence": 0.90,
            "reason": "Existing V14 dependency",
        }]

        result = infer_domain_dependencies(
            self.tasks,
            existing_dependencies=existing,
        )

        self.assertTrue(
            any(
                item["reason"] == "Existing V14 dependency"
                for item in result["dependencies"]
            )
        )

    def test_duplicate_dependency_is_not_added(self):
        existing = [{
            "predecessor": "T001",
            "successor": "T002",
            "dependency_type": "FS",
            "confidence": 0.90,
            "reason": "Existing dependency",
        }]

        result = infer_domain_dependencies(
            self.tasks,
            existing_dependencies=existing,
        )

        matching = [
            item
            for item in result["dependencies"]
            if (
                item["predecessor"] == "T001"
                and item["successor"] == "T002"
            )
        ]

        self.assertEqual(len(matching), 1)

    def test_missing_object_information_requires_review(self):
        tasks = [
            {
                "task_id": "T001",
                "canonical_action": "create",
            },
            {
                "task_id": "T002",
                "canonical_action": "assign",
            },
        ]

        result = infer_domain_dependencies(tasks)

        self.assertEqual(
            len(result["review_candidates"]),
            1,
        )

        self.assertEqual(
            len(result["dependencies"]),
            0,
        )

    def test_mismatched_objects_are_not_linked(self):
        tasks = [
            {
                "task_id": "T001",
                "canonical_action": "create",
                "objects": ["customer account"],
            },
            {
                "task_id": "T002",
                "canonical_action": "assign",
                "objects": ["employee role"],
            },
        ]

        result = infer_domain_dependencies(tasks)

        self.assertEqual(
            len(result["dependencies"]),
            0,
        )

        self.assertEqual(
            len(result["review_candidates"]),
            0,
        )

    def test_duplicate_task_ids_are_rejected(self):
        tasks = [
            {"task_id": "T001", "canonical_action": "create"},
            {"task_id": "T001", "canonical_action": "assign"},
        ]

        with self.assertRaises(ValueError):
            infer_domain_dependencies(tasks)

    def test_missing_task_id_is_rejected(self):
        tasks = [
            {"canonical_action": "create"},
        ]

        with self.assertRaises(ValueError):
            infer_domain_dependencies(tasks)

    def test_cycle_is_detected(self):
        tasks = [
            {"task_id": "T001"},
            {"task_id": "T002"},
            {"task_id": "T003"},
        ]

        dependencies = [
            {
                "predecessor": "T001",
                "successor": "T002",
            },
            {
                "predecessor": "T002",
                "successor": "T003",
            },
            {
                "predecessor": "T003",
                "successor": "T001",
            },
        ]

        result = validate_dependency_dag(
            ["T001", "T002", "T003"],
            dependencies,
        )

        self.assertFalse(result["valid"])
        self.assertTrue(result["has_cycle"])

    def test_invalid_dependency_reference_is_detected(self):
        dependencies = [
            {
                "predecessor": "T001",
                "successor": "T999",
            }
        ]

        result = validate_dependency_dag(
            ["T001", "T002"],
            dependencies,
        )

        self.assertFalse(result["valid"])
        self.assertTrue(
            any(
                "Unknown successor" in error
                for error in result["errors"]
            )
        )


if __name__ == "__main__":
    unittest.main()
