import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.domain_quality_engine_v18 import (
    analyze_domain_task_quality_v18,
    analyze_acceptance_criteria_coverage,
    detect_duplicate_tasks,
    evaluate_task_quality,
)


class TestDomainQualityEngineV18(unittest.TestCase):

    def setUp(self):
        self.tasks = [
            {
                "task_id": "T001",
                "task_name": "Create employee account",
                "task_description": (
                    "Implement an API to create employee accounts "
                    "with validated employee information."
                ),
                "required_roles": ["Backend Developer"],
                "acceptance_criteria_ids": ["AC001"],
            },
            {
                "task_id": "T002",
                "task_name": "Display employee profile",
                "task_description": (
                    "Display the saved employee profile information "
                    "on the employee dashboard."
                ),
                "required_roles": ["Frontend Developer"],
                "acceptance_criteria_ids": ["AC002"],
            },
        ]

        self.criteria = [
            {
                "criterion_id": "AC001",
                "description": (
                    "The system must create employee accounts "
                    "after validating employee information."
                ),
            },
            {
                "criterion_id": "AC002",
                "description": (
                    "The system must display employee profile information."
                ),
            },
            {
                "criterion_id": "AC003",
                "description": (
                    "The system must send an account confirmation email."
                ),
            },
        ]

    def test_complete_v18_pipeline(self):
        result = analyze_domain_task_quality_v18(
            self.tasks,
            self.criteria,
            domain_id="generic",
        )

        self.assertTrue(result["success"])
        self.assertEqual(result["version"], "V18")
        self.assertIn("task_quality", result)
        self.assertIn("acceptance_criteria_coverage", result)
        self.assertIn("duplicate_tasks", result)
        self.assertIn("human_review", result)

    def test_explicit_acceptance_criteria_coverage(self):
        result = analyze_acceptance_criteria_coverage(
            self.tasks,
            self.criteria,
        )

        self.assertIn("AC001", result["covered_criteria"])
        self.assertIn("AC002", result["covered_criteria"])
        self.assertIn("AC003", result["missing_criteria"])

    def test_missing_criterion_is_reported(self):
        result = analyze_domain_task_quality_v18(
            self.tasks,
            self.criteria,
        )

        missing = result["acceptance_criteria_coverage"]["missing_criteria"]
        self.assertIn("AC003", missing)

    def test_duplicate_tasks_are_detected(self):
        tasks = [
            {
                "task_id": "T001",
                "task_name": "Create employee account",
            },
            {
                "task_id": "T002",
                "task_name": "Create employee account",
            },
        ]

        duplicates = detect_duplicate_tasks(tasks)

        self.assertEqual(len(duplicates), 1)
        self.assertEqual(
            duplicates[0]["status"],
            "POTENTIAL_DUPLICATE_REQUIRES_REVIEW",
        )

    def test_missing_role_requires_review(self):
        task = {
            "task_id": "T001",
            "task_name": "Create employee account",
            "task_description": (
                "Implement an API to create employee accounts."
            ),
        }

        result = evaluate_task_quality(task)

        self.assertTrue(result["review_required"])
        self.assertIn(
            "role_assignment",
            [check["check"] for check in result["checks"]],
        )

    def test_vague_task_wording_is_flagged(self):
        task = {
            "task_id": "T001",
            "task_name": "Manage employee information",
            "task_description": (
                "Handle various employee information operations."
            ),
            "required_roles": ["Backend Developer"],
        }

        result = evaluate_task_quality(task)

        self.assertTrue(result["vague_terms_found"])
        self.assertTrue(result["review_required"])

    def test_invalid_criterion_reference_is_detected(self):
        tasks = [
            {
                "task_id": "T001",
                "task_name": "Create employee account",
                "acceptance_criteria_ids": ["AC999"],
            }
        ]

        result = analyze_domain_task_quality_v18(
            tasks,
            self.criteria,
        )

        invalid_links = result[
            "acceptance_criteria_coverage"
        ]["invalid_links"]

        self.assertEqual(len(invalid_links), 1)
        self.assertEqual(
            invalid_links[0]["criterion_id"],
            "AC999",
        )

    def test_duplicate_task_ids_are_rejected(self):
        tasks = [
            {"task_id": "T001", "task_name": "Create employee account"},
            {"task_id": "T001", "task_name": "Display employee profile"},
        ]

        result = analyze_domain_task_quality_v18(
            tasks,
            self.criteria,
        )

        self.assertFalse(result["success"])

    def test_domain_configuration_is_preserved(self):
        result = analyze_domain_task_quality_v18(
            self.tasks,
            self.criteria,
            domain_id="healthcare",
        )

        self.assertEqual(result["domain_id"], "healthcare")

    def test_custom_quality_configuration(self):
        task = {
            "task_id": "T001",
            "task_name": "Create employee account",
            "task_description": "Create employee accounts.",
            "required_roles": ["Backend Developer"],
        }

        config = {
            "minimum_description_words": 2,
            "minimum_quality_score": 60,
            "vague_terms": ["manage"],
            "duplicate_similarity_threshold": 0.90,
            "required_task_fields": ["task_id", "task_name"],
        }

        result = evaluate_task_quality(task, config)

        self.assertEqual(result["quality_status"], "PASS")

    def test_empty_task_list(self):
        result = analyze_domain_task_quality_v18(
            [],
            self.criteria,
        )

        self.assertTrue(result["success"])
        self.assertEqual(result["summary"]["total_tasks"], 0)

    def test_invalid_input_is_rejected(self):
        result = analyze_domain_task_quality_v18(
            "not a task list",
            self.criteria,
        )

        self.assertFalse(result["success"])
        self.assertIn("validation", result)


if __name__ == "__main__":
    unittest.main()
