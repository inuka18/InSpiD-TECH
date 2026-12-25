import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.acceptance_criteria_decomposer import (
    decompose_acceptance_criteria
)


class TestAcceptanceCriteriaDecomposer(unittest.TestCase):

    def setUp(self):
        self.tasks = [
            {
                "task_id": "REQ-203-T001",
                "task_name": "Upload profile pictures",
                "subtasks": [
                    {
                        "subtask_id": "REQ-203-T001-S01",
                        "subtask_name": "Implement image upload interface",
                        "description": "Build the image upload interface."
                    },
                    {
                        "subtask_id": "REQ-203-T001-S02",
                        "subtask_name": "Store uploaded images",
                        "description": "Save uploaded images."
                    }
                ]
            }
        ]

    def test_existing_upload_work_is_covered(self):
        result = decompose_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["Users can upload profile pictures."]
        )

        self.assertEqual(
            result["coverage_summary"]["potentially_covered"],
            1
        )

    def test_missing_validation_work_is_recommended(self):
        result = decompose_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["The system validates image size."]
        )

        self.assertEqual(
            result["coverage_summary"]["additional_subtasks_recommended"],
            1
        )

        self.assertEqual(
            result["recommended_subtasks"][0]["required_action"],
            "validate"
        )

    def test_missing_display_work_is_recommended(self):
        result = decompose_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["The uploaded image is displayed."]
        )

        self.assertEqual(
            result["coverage_summary"]["additional_subtasks_recommended"],
            1
        )

    def test_unknown_action_requires_review(self):
        result = decompose_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["The system supports voice recognition."]
        )

        self.assertEqual(
            result["coverage_summary"]["needs_human_review"],
            1
        )

    def test_all_criteria_are_accounted_for(self):
        criteria = [
            "Users can upload profile pictures.",
            "The system validates image size.",
            "The uploaded image is displayed.",
            "The system supports voice recognition."
        ]

        result = decompose_acceptance_criteria(
            "REQ-203",
            self.tasks,
            criteria
        )

        summary = result["coverage_summary"]

        accounted_for = (
            summary["potentially_covered"]
            + summary["additional_subtasks_recommended"]
            + summary["needs_human_review"]
        )

        self.assertEqual(accounted_for, len(criteria))


if __name__ == "__main__":
    unittest.main()
