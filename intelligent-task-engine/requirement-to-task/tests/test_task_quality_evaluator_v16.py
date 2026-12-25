import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.task_quality_evaluator_v16 import (
    evaluate_task_quality,
)


class TestTaskQualityEvaluatorV16(unittest.TestCase):

    def test_valid_task_passes(self):
        tasks = [{
            "task_id": "T001",
            "task_name": "Create user accounts",
            "description": "Develop the account creation functionality.",
            "required_roles": ["Backend Developer"],
            "requirement_id": "REQ-101",
        }]

        result = evaluate_task_quality(tasks)

        evaluation = result["task_evaluations"][0]

        self.assertEqual(evaluation["decision"], "pass")
        self.assertEqual(evaluation["quality_score"], 100)

    def test_missing_task_id_is_rejected(self):
        tasks = [{
            "task_name": "Create user accounts",
            "description": "Create account functionality.",
            "required_roles": ["Backend Developer"],
            "requirement_id": "REQ-101",
        }]

        result = evaluate_task_quality(tasks)

        self.assertEqual(
            result["task_evaluations"][0]["decision"],
            "reject",
        )

    def test_duplicate_task_ids_are_rejected(self):
        tasks = [
            {
                "task_id": "T001",
                "task_name": "Create user accounts",
                "requirement_id": "REQ-101",
            },
            {
                "task_id": "T001",
                "task_name": "Generate sales reports",
                "requirement_id": "REQ-102",
            },
        ]

        result = evaluate_task_quality(tasks)

        self.assertEqual(
            result["summary"]["rejected"],
            2,
        )

    def test_duplicate_task_names_need_review(self):
        tasks = [
            {
                "task_id": "T001",
                "task_name": "Create user accounts",
                "requirement_id": "REQ-101",
            },
            {
                "task_id": "T002",
                "task_name": "Create user accounts",
                "requirement_id": "REQ-101",
            },
        ]

        result = evaluate_task_quality(tasks)

        self.assertEqual(
            len(result["duplicate_tasks"]),
            1,
        )

        self.assertEqual(
            result["summary"]["needs_review"],
            2,
        )

    def test_missing_role_is_flagged(self):
        tasks = [{
            "task_id": "T001",
            "task_name": "Create user accounts",
            "description": "Create account functionality.",
            "requirement_id": "REQ-101",
        }]

        result = evaluate_task_quality(tasks)

        codes = [
            issue["code"]
            for issue in result["task_evaluations"][0]["issues"]
        ]

        self.assertIn("missing_resource_role", codes)

    def test_missing_traceability_is_flagged(self):
        tasks = [{
            "task_id": "T001",
            "task_name": "Create user accounts",
            "description": "Create account functionality.",
            "required_roles": ["Backend Developer"],
        }]

        result = evaluate_task_quality(tasks)

        codes = [
            issue["code"]
            for issue in result["task_evaluations"][0]["issues"]
        ]

        self.assertIn("missing_traceability", codes)

    def test_vague_wording_is_flagged(self):
        tasks = [{
            "task_id": "T001",
            "task_name": "Create user accounts",
            "description": "Implement the feature properly.",
            "required_roles": ["Backend Developer"],
            "requirement_id": "REQ-101",
        }]

        result = evaluate_task_quality(tasks)

        codes = [
            issue["code"]
            for issue in result["task_evaluations"][0]["issues"]
        ]

        self.assertIn("vague_wording", codes)

    def test_acceptance_criteria_review_is_flagged(self):
        tasks = [{
            "task_id": "T001",
            "task_name": "Validate profile pictures",
            "description": "Validate uploaded profile pictures.",
            "required_roles": ["Backend Developer"],
            "requirement_id": "REQ-101",
            "coverage_status": "partially_covered",
        }]

        result = evaluate_task_quality(tasks)

        codes = [
            issue["code"]
            for issue in result["task_evaluations"][0]["issues"]
        ]

        self.assertIn("acceptance_criteria_coverage", codes)

    def test_similar_tasks_are_detected(self):
        tasks = [
            {
                "task_id": "T001",
                "task_name": "Create user account profile",
            },
            {
                "task_id": "T002",
                "task_name": "Create user profile account",
            },
        ]

        result = evaluate_task_quality(tasks)

        self.assertGreaterEqual(
            len(result["similar_tasks"]),
            1,
        )

    def test_empty_task_list(self):
        result = evaluate_task_quality([])

        self.assertEqual(result["total_tasks"], 0)
        self.assertEqual(result["summary"]["passed"], 0)

    def test_invalid_input(self):
        with self.assertRaises(TypeError):
            evaluate_task_quality("invalid input")


if __name__ == "__main__":
    unittest.main()
