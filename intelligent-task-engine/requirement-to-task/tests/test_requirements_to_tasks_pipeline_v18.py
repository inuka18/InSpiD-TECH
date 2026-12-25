import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest
from unittest.mock import patch

from nlp.requirements_to_tasks_pipeline_v18 import (
    run_requirements_to_tasks_pipeline,
    _extract_existing_dependencies,
    _flatten_generated_tasks,
)


class TestRequirementsToTasksPipelineV18(unittest.TestCase):

    def setUp(self):
        self.requirement = {
            "requirement_id": "REQ-101",
            "description": (
                "The system shall allow administrators to create "
                "employee accounts and assign user roles."
            ),
            "acceptance_criteria": [
                {
                    "criterion_id": "AC-001",
                    "description": "An administrator can create an employee account.",
                },
                {
                    "criterion_id": "AC-002",
                    "description": "An administrator can assign a role.",
                },
            ],
        }

        self.generated_tasks = [
            {
                "task_id": "REQ-101-T001",
                "requirement_id": "REQ-101",
                "task_name": "Create employee accounts",
                "description": "Create employee accounts.",
                "source_action": "create",
                "canonical_action": "create",
                "objects": ["employee accounts"],
                "required_roles": ["Backend Developer"],
                "acceptance_criteria": [
                    {
                        "criterion_id": "AC-001",
                        "description": "An administrator can create an employee account.",
                    }
                ],
                "acceptance_criteria_ids": ["AC-001"],
                "subtasks": [
                    {
                        "subtask_id": "REQ-101-T001-S01",
                        "subtask_name": "Define required fields",
                        "description": "Define required employee account fields.",
                        "sequence": 1,
                        "depends_on": [],
                        "acceptance_criteria": [],
                    },
                    {
                        "subtask_id": "REQ-101-T001-S02",
                        "subtask_name": "Implement account creation",
                        "description": "Implement employee account creation.",
                        "sequence": 2,
                        "depends_on": ["REQ-101-T001-S01"],
                        "acceptance_criteria": [
                            {
                                "criterion_id": "AC-001",
                                "description": "An administrator can create an employee account.",
                            }
                        ],
                        "acceptance_criteria_ids": ["AC-001"],
                    },
                ],
            }
        ]

        self.generator_result = {
            "requirement_id": "REQ-101",
            "requirement_description": self.requirement["description"],
            "generated_tasks": self.generated_tasks,
            "generated_task_count": 1,
            "domain_configuration": {
                "domain_id": "generic",
                "domain_name": "Generic",
                "available_roles": ["Backend Developer"],
            },
            "task_quality_evaluation": {
                "version": "V16",
                "total_tasks": 1,
            },
            "acceptance_criteria_decomposition": {
                "recommended_subtasks": [],
            },
            "acceptance_criteria_coverage_analysis": {
                "recommended_subtasks": [],
            },
        }

        self.dependency_result = {
            "success": True,
            "domain_id": "generic",
            "v14": {"success": True},
            "v17_2": {"validation": {"valid": True}},
            "v15": {"success": True},
            "final_dependencies": [
                {
                    "predecessor": "REQ-101-T001-S01",
                    "successor": "REQ-101-T001-S02",
                    "dependency_type": "FS",
                }
            ],
            "human_review_candidates": [],
            "execution_levels": [],
            "ready_tasks": [],
            "blocked_tasks": [],
            "parallel_groups": [],
            "summary": {
                "work_item_count": 2,
                "final_dependency_count": 1,
            },
        }

        self.quality_result = {
            "success": True,
            "version": "V18",
            "domain_id": "generic",
            "average_quality_score": 90.0,
            "summary": {
                "total_tasks": 3,
                "passed": 2,
                "needs_review": 1,
            },
            "human_review": {},
            "acceptance_criteria_coverage": {
                "total_criteria": 2,
                "covered_criteria": ["AC-001"],
                "missing_criteria": ["AC-002"],
            },
        }

    def test_flatten_preserves_parent_and_subtask_ids(self):
        parents, subtasks, quality_tasks = _flatten_generated_tasks(
            self.generated_tasks,
            {"AC-001", "AC-002"},
        )

        self.assertEqual(len(parents), 1)
        self.assertEqual(len(subtasks), 2)
        self.assertEqual(len(quality_tasks), 3)

        self.assertEqual(
            parents[0]["task_id"],
            "REQ-101-T001",
        )

        self.assertEqual(
            subtasks[0]["subtask_id"],
            "REQ-101-T001-S01",
        )

        self.assertEqual(
            quality_tasks[2]["task_id"],
            "REQ-101-T001-S02",
        )

        self.assertEqual(
            quality_tasks[2]["parent_task_id"],
            "REQ-101-T001",
        )

    def test_existing_dependencies_are_converted_to_edges(self):
        subtasks = [
            {
                "subtask_id": "TASK-01",
                "depends_on": [],
            },
            {
                "subtask_id": "TASK-02",
                "depends_on": ["TASK-01"],
            },
        ]

        dependencies = _extract_existing_dependencies(subtasks)

        self.assertEqual(len(dependencies), 1)
        self.assertEqual(
            dependencies[0]["predecessor"],
            "TASK-01",
        )
        self.assertEqual(
            dependencies[0]["successor"],
            "TASK-02",
        )
        self.assertEqual(
            dependencies[0]["dependency_type"],
            "FS",
        )

    def test_pipeline_completes_successfully(self):
        with patch(
            "nlp.requirements_to_tasks_pipeline_v18.generate_dynamic_tasks",
            return_value=self.generator_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_dependency_pipeline",
            return_value=self.dependency_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_task_quality_v18",
            return_value=self.quality_result,
        ):

            result = run_requirements_to_tasks_pipeline(
                self.requirement
            )

        self.assertTrue(result["success"])
        self.assertEqual(
            result["pipeline_version"],
            "V18_INTEGRATED",
        )
        self.assertEqual(
            result["summary"]["generated_parent_tasks"],
            1,
        )
        self.assertEqual(
            result["summary"]["generated_subtasks"],
            2,
        )
        self.assertTrue(
            result["summary"]["v16_evaluation_preserved"]
        )
        self.assertTrue(
            result["summary"]["v18_evaluation_completed"]
        )

    def test_v18_receives_normalised_parent_and_subtasks(self):
        with patch(
            "nlp.requirements_to_tasks_pipeline_v18.generate_dynamic_tasks",
            return_value=self.generator_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_dependency_pipeline",
            return_value=self.dependency_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_task_quality_v18",
            return_value=self.quality_result,
        ) as quality_mock:

            run_requirements_to_tasks_pipeline(self.requirement)

        quality_kwargs = quality_mock.call_args.kwargs
        quality_tasks = quality_kwargs["tasks"]

        self.assertEqual(len(quality_tasks), 3)

        self.assertEqual(
            quality_tasks[0]["task_id"],
            "REQ-101-T001",
        )

        self.assertEqual(
            quality_tasks[1]["task_id"],
            "REQ-101-T001-S01",
        )

        self.assertEqual(
            quality_tasks[2]["task_id"],
            "REQ-101-T001-S02",
        )

    def test_explicit_criterion_links_are_preserved(self):
        with patch(
            "nlp.requirements_to_tasks_pipeline_v18.generate_dynamic_tasks",
            return_value=self.generator_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_dependency_pipeline",
            return_value=self.dependency_result,
        ), patch(
            "nlp.requirements_to_tasks_pipeline_v18.analyze_domain_task_quality_v18",
            return_value=self.quality_result,
        ) as quality_mock:

            run_requirements_to_tasks_pipeline(self.requirement)

        quality_tasks = quality_mock.call_args.kwargs["tasks"]

        parent = quality_tasks[0]
        child = quality_tasks[2]

        self.assertEqual(
            parent["acceptance_criteria_ids"],
            ["AC-001"],
        )

        self.assertEqual(
            child["acceptance_criteria_ids"],
            ["AC-001"],
        )

    def test_invalid_requirement_is_rejected(self):
        result = run_requirements_to_tasks_pipeline(
            "This is not a requirement dictionary."
        )

        self.assertFalse(result["success"])
        self.assertEqual(
            result["stopped_at"],
            "INPUT_VALIDATION",
        )

    def test_missing_criterion_id_is_rejected(self):
        invalid_requirement = {
            "requirement_id": "REQ-102",
            "description": "Create a customer account.",
            "acceptance_criteria": [
                {
                    "description": "The customer account can be created."
                }
            ],
        }

        result = run_requirements_to_tasks_pipeline(
            invalid_requirement
        )

        self.assertFalse(result["success"])
        self.assertEqual(
            result["stopped_at"],
            "INPUT_VALIDATION",
        )

    def test_duplicate_criterion_ids_are_rejected(self):
        invalid_requirement = {
            "requirement_id": "REQ-103",
            "description": "Create a customer account.",
            "acceptance_criteria": [
                {"criterion_id": "AC-001", "description": "First."},
                {"criterion_id": "AC-001", "description": "Second."},
            ],
        }

        result = run_requirements_to_tasks_pipeline(
            invalid_requirement
        )

        self.assertFalse(result["success"])
        self.assertIn(
            "Duplicate acceptance criterion IDs",
            result["reason"],
        )

    def test_generator_exception_is_handled(self):
        with patch(
            "nlp.requirements_to_tasks_pipeline_v18.generate_dynamic_tasks",
            side_effect=RuntimeError("Generator failed"),
        ):
            result = run_requirements_to_tasks_pipeline(
                self.requirement
            )

        self.assertFalse(result["success"])
        self.assertEqual(
            result["stopped_at"],
            "TASK_GENERATION",
        )


if __name__ == "__main__":
    unittest.main()
