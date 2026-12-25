import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.acceptance_criteria_coverage import (
    analyze_acceptance_criteria_coverage
)


class TestAcceptanceCriteriaCoverage(unittest.TestCase):

    def setUp(self):
        self.requirement_id = "REQ-301"

    def test_complete_keyword_coverage(self):
        tasks = [
            {
                "task_id": "T001",
                "subtasks": [
                    {
                        "subtask_id": "T001-S01",
                        "subtask_name": "Validate employee email address",
                        "description": "Validate the employee email address."
                    }
                ]
            }
        ]

        criteria = [
            "The system must validate employee email address."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        self.assertEqual(
            result["coverage_summary"]["potentially_covered"],
            1
        )

        self.assertEqual(
            result["coverage_summary"]["not_covered"],
            0
        )

    def test_partial_coverage_detects_missing_detail(self):
        tasks = [
            {
                "task_id": "T001",
                "subtasks": [
                    {
                        "subtask_id": "T001-S01",
                        "subtask_name": "Validate uploaded images",
                        "description": "Check uploaded image files."
                    }
                ]
            }
        ]

        criteria = [
            "The system must validate uploaded image size."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        self.assertEqual(
            result["coverage_summary"]["partially_covered"],
            1
        )

        self.assertEqual(
            result["coverage_summary"]["additional_subtasks_recommended"],
            1
        )

        recommendation = result["recommended_subtasks"][0]

        self.assertIn(
            "size",
            recommendation["missing_details"]
        )

    def test_wrong_target_is_not_covered(self):
        tasks = [
            {
                "task_id": "T001",
                "subtasks": [
                    {
                        "subtask_id": "T001-S01",
                        "subtask_name": "Validate employee email",
                        "description": "Check employee email information."
                    }
                ]
            }
        ]

        criteria = [
            "The system must validate uploaded document format."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        self.assertEqual(
            result["coverage_summary"]["not_covered"],
            1
        )

    def test_unknown_action_requires_review(self):
        tasks = []

        criteria = [
            "The system shall support secure user sessions."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        self.assertEqual(
            result["coverage_summary"]["needs_human_review"],
            1
        )

    def test_recommendation_ids_are_unique(self):
        tasks = []

        criteria = [
            "The system must validate employee email.",
            "The system must display monthly sales reports."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        ids = [
            item["suggested_subtask_id"]
            for item in result["recommended_subtasks"]
        ]

        self.assertEqual(len(ids), 2)
        self.assertEqual(len(set(ids)), 2)

    def test_all_criteria_are_accounted_for(self):
        tasks = [
            {
                "task_id": "T001",
                "subtasks": [
                    {
                        "subtask_id": "T001-S01",
                        "subtask_name": "Validate employee email address",
                        "description": "Validate employee email address."
                    }
                ]
            }
        ]

        criteria = [
            "The system must validate employee email address.",
            "The system must display employee profile.",
            "The system shall support secure sessions."
        ]

        result = analyze_acceptance_criteria_coverage(
            self.requirement_id,
            tasks,
            criteria
        )

        summary = result["coverage_summary"]

        accounted_for = (
            summary["potentially_covered"]
            + summary["partially_covered"]
            + summary["not_covered"]
            + summary["needs_human_review"]
        )

        self.assertEqual(accounted_for, len(criteria))


if __name__ == "__main__":
    unittest.main()
