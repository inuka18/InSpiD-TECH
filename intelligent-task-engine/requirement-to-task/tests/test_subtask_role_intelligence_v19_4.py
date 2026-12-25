import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.dynamic_task_generator import recommend_subtask_roles
from nlp.domain_configuration_v17 import load_domain_profile


class TestSubtaskRoleIntelligenceV194(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.profile = load_domain_profile("generic")

    def test_backend_recommendation(self):
        result = recommend_subtask_roles(
            "Implement backend API",
            "employee accounts",
            self.profile
        )

        self.assertIn("Backend Developer", result["roles"])
        self.assertEqual(result["status"], "recommended")

    def test_database_recommendation(self):
        result = recommend_subtask_roles(
            "Save employee information",
            "employee records",
            self.profile
        )

        self.assertEqual(
            result["roles"],
            ["Database Developer"]
        )

    def test_qa_recommendation(self):
        result = recommend_subtask_roles(
            "Validate input data",
            "employee information",
            self.profile
        )

        self.assertEqual(result["roles"], ["QA Engineer"])

    def test_frontend_recommendation(self):
        result = recommend_subtask_roles(
            "Develop dashboard interface",
            "sales reports",
            self.profile
        )

        self.assertEqual(
            result["roles"],
            ["Frontend Developer"]
        )

    def test_unknown_task_requires_review(self):
        result = recommend_subtask_roles(
            "Investigate an unusual business process",
            "employee accounts",
            self.profile
        )

        self.assertEqual(result["roles"], [])
        self.assertEqual(result["status"], "requires_review")

    def test_explanation_is_returned(self):
        result = recommend_subtask_roles(
            "Save employee information",
            "employee records",
            self.profile
        )

        self.assertTrue(result["explanation"])
        self.assertIn(
            "save",
            result["explanation"][0]["matched_keywords"]
        )

    def test_priority_selects_stronger_rule(self):
        profile = {
            "roles": [
                {"name": "Backend Developer"},
                {"name": "Database Developer"}
            ],
            "subtask_role_rules": [
                {
                    "rule_id": "BACKEND",
                    "keywords": ["save"],
                    "roles": ["Backend Developer"],
                    "priority": 50
                },
                {
                    "rule_id": "DATABASE",
                    "keywords": ["save"],
                    "roles": ["Database Developer"],
                    "priority": 90
                }
            ]
        }

        result = recommend_subtask_roles(
            "Save employee information",
            "employee records",
            profile
        )

        self.assertEqual(
            result["roles"],
            ["Database Developer"]
        )

    def test_invalid_profile_requires_review(self):
        result = recommend_subtask_roles(
            "Implement API",
            "employee accounts",
            None
        )

        self.assertEqual(result["roles"], [])
        self.assertEqual(result["status"], "requires_review")


if __name__ == "__main__":
    unittest.main()
