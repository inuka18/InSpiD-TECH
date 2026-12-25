import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.acceptance_criteria_mapper import map_acceptance_criteria


class TestAcceptanceCriteriaMapper(unittest.TestCase):

    def setUp(self):
        self.tasks = [
            {
                "task_id": "REQ-203-T001",
                "task_name": "Upload profile pictures",
                "source_action": "upload",
                "objects": ["profile pictures"]
            },
            {
                "task_id": "REQ-203-T002",
                "task_name": "Update personal information",
                "source_action": "update",
                "objects": ["personal information"]
            }
        ]

    def test_upload_criterion_mapping(self):
        result = map_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["Users can upload profile pictures."]
        )

        self.assertEqual(result["mapped_count"], 1)
        self.assertEqual(
            result["mappings"][0]["mapped_task_id"],
            "REQ-203-T001"
        )

    def test_validation_criterion_mapping(self):
        result = map_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["The system validates uploaded images."]
        )

        self.assertEqual(result["mapped_count"], 1)

    def test_unmatched_criterion_is_preserved(self):
        result = map_acceptance_criteria(
            "REQ-203",
            self.tasks,
            ["The system supports voice recognition."]
        )

        self.assertEqual(result["unmatched_count"], 1)
        self.assertEqual(
            result["unmatched_acceptance_criteria"][0]["review_status"],
            "unmatched"
        )

    def test_all_criteria_are_accounted_for(self):
        criteria = [
            "Users can upload profile pictures.",
            "The system validates uploaded images.",
            "The system supports voice recognition."
        ]

        result = map_acceptance_criteria(
            "REQ-203",
            self.tasks,
            criteria
        )

        self.assertEqual(
            result["total_criteria"],
            len(criteria)
        )


if __name__ == "__main__":
    unittest.main()
