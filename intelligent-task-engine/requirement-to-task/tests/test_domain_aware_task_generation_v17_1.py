import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.dynamic_task_generator import generate_dynamic_tasks


class TestDomainAwareTaskGeneration(unittest.TestCase):

    def setUp(self):
        self.requirement = {
            "requirement_id": "REQ-H001",
            "description": (
                "The system shall register patient records."
            ),
            "acceptance_criteria": [
                "The system should save patient records.",
                "The system should validate patient information."
            ],
            "priority": "High"
        }

    def test_healthcare_profile_is_loaded(self):
        result = generate_dynamic_tasks(
            self.requirement,
            domain_id="healthcare"
        )

        self.assertEqual(
            result["domain_configuration"]["domain_id"],
            "healthcare"
        )

    def test_healthcare_action_is_normalized(self):
        result = generate_dynamic_tasks(
            self.requirement,
            domain_id="healthcare"
        )

        tasks = result["generated_tasks"]

        self.assertTrue(len(tasks) > 0)

        self.assertEqual(
            tasks[0]["canonical_action"],
            "create"
        )

    def test_domain_templates_are_used(self):
        result = generate_dynamic_tasks(
            self.requirement,
            domain_id="healthcare"
        )

        subtasks = result["generated_tasks"][0]["subtasks"]

        self.assertIn(
            "Implement record creation for patient records",
            [
                subtask["subtask_name"]
                for subtask in subtasks
            ]
        )

    def test_v16_quality_result_is_preserved(self):
        result = generate_dynamic_tasks(
            self.requirement,
            domain_id="healthcare"
        )

        self.assertIn(
            "task_quality_evaluation",
            result
        )

    def test_acceptance_criteria_outputs_are_preserved(self):
        result = generate_dynamic_tasks(
            self.requirement,
            domain_id="healthcare"
        )

        self.assertIn(
            "acceptance_criteria_traceability",
            result
        )

        self.assertIn(
            "acceptance_criteria_decomposition",
            result
        )

        self.assertIn(
            "acceptance_criteria_coverage_analysis",
            result
        )

    def test_legacy_default_still_works(self):
        result = generate_dynamic_tasks(
            self.requirement
        )

        self.assertEqual(
            result["domain_configuration"],
            None
        )

        self.assertGreater(
            result["generated_task_count"],
            0
        )

    def test_unknown_domain_is_rejected(self):
        with self.assertRaises(FileNotFoundError):
            generate_dynamic_tasks(
                self.requirement,
                domain_id="unknown_domain"
            )


if __name__ == "__main__":
    unittest.main()
