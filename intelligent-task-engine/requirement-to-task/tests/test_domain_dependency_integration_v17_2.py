import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.domain_dependency_integration_v17_2 import (
    analyze_domain_dependency_pipeline,
)


class TestDomainDependencyIntegrationV172(unittest.TestCase):

    def setUp(self):
        self.parent_tasks = [
            {
                "task_id": "T001",
                "task_name": "Create employee account",
                "source_action": "create",
                "requirement_id": "REQ-101",
            },
            {
                "task_id": "T002",
                "task_name": "Assign employee role",
                "source_action": "assign",
                "requirement_id": "REQ-101",
            },
        ]

        self.existing_subtasks = [
            {
                "task_id": "T001-S01",
                "task_name": "Create employee account",
                "source_action": "create",
                "objects": ["employee account"],
                "required_roles": ["Backend Developer"],
            },
            {
                "task_id": "T002-S01",
                "task_name": "Assign employee role",
                "source_action": "assign",
                "objects": ["employee account"],
                "required_roles": ["Backend Developer"],
            },
        ]

        self.recommended_subtasks = []

    def test_complete_pipeline_runs(self):
        result = analyze_domain_dependency_pipeline(
            parent_tasks=self.parent_tasks,
            existing_subtasks=self.existing_subtasks,
            recommended_subtasks=self.recommended_subtasks,
            domain_id="generic",
        )

        self.assertTrue(result["success"])

    def test_all_three_stages_return_results(self):
        result = analyze_domain_dependency_pipeline(
            self.parent_tasks,
            self.existing_subtasks,
            self.recommended_subtasks,
        )

        self.assertIsNotNone(result["v14"])
        self.assertIsNotNone(result["v17_2"])
        self.assertIsNotNone(result["v15"])

    def test_domain_dependency_reaches_v15(self):
        result = analyze_domain_dependency_pipeline(
            self.parent_tasks,
            self.existing_subtasks,
            self.recommended_subtasks,
        )

        dependencies = result["final_dependencies"]

        self.assertTrue(
            any(
                dependency["predecessor"] == "T001-S01"
                and dependency["successor"] == "T002-S01"
                for dependency in dependencies
            )
        )

    def test_resource_capacity_is_passed_to_v15(self):
        result = analyze_domain_dependency_pipeline(
            self.parent_tasks,
            self.existing_subtasks,
            self.recommended_subtasks,
            resource_capacity={
                "Backend Developer": 2,
            },
        )

        self.assertEqual(
            result["v15"]["resource_evaluation"],
            "evaluated",
        )

    def test_without_resource_capacity_no_resource_claim(self):
        result = analyze_domain_dependency_pipeline(
            self.parent_tasks,
            self.existing_subtasks,
            self.recommended_subtasks,
        )

        self.assertEqual(
            result["v15"]["resource_evaluation"],
            "not_provided",
        )


if __name__ == "__main__":
    unittest.main()
