import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

import unittest

from nlp.dynamic_task_generator import (
    generate_subtasks,
    recommend_subtask_roles
)

from nlp.domain_configuration_v17 import load_domain_profile


class TestSubtaskRoleRecommendationsV193(unittest.TestCase):

    def test_generic_backend_subtask_role(self):
        profile = load_domain_profile("generic")

        roles = recommend_subtask_roles(
            "Implement creation logic",
            "employee accounts",
            profile
        )

        self.assertEqual(
            roles["roles"],
            ["Backend Developer"]
        )
        self.assertEqual(roles["status"], "recommended")
        self.assertTrue(roles["explanation"])

    def test_generic_validation_subtask_role(self):
        profile = load_domain_profile("generic")

        roles = recommend_subtask_roles(
            "Validate input data",
            "employee accounts",
            profile
        )

        self.assertEqual(
            roles["roles"],
            ["QA Engineer"]
        )

    def test_generic_database_subtask_role(self):
        profile = load_domain_profile("generic")

        roles = recommend_subtask_roles(
            "Save the created information",
            "employee accounts",
            profile
        )

        self.assertEqual(
            roles["roles"],
            ["Database Developer"]
        )

    def test_healthcare_subtask_roles(self):
        profile = load_domain_profile("healthcare")

        backend_roles = recommend_subtask_roles(
            "Implement record creation",
            "patient records",
            profile
        )

        qa_roles = recommend_subtask_roles(
            "Validate required information",
            "patient records",
            profile
        )

        self.assertEqual(
            backend_roles["roles"],
            ["Healthcare Backend Developer"]
        )

        self.assertEqual(
            qa_roles["roles"],
            ["Healthcare QA Engineer"]
        )

    def test_unknown_stage_requires_review(self):
        profile = load_domain_profile("generic")

        roles = recommend_subtask_roles(
            "Coordinate an unusual external activity",
            "employee accounts",
            profile
        )

        self.assertEqual(roles["roles"], [])
        self.assertEqual(roles["status"], "requires_review")

    def test_subtask_dependencies_and_acceptance_criteria_preserved(self):
        profile = load_domain_profile("generic")

        criteria = ["The employee account must be saved."]

        subtasks = generate_subtasks(
            action="create",
            objects=["employee accounts"],
            parent_id="T001",
            criteria=criteria,
            domain_profile=profile
        )

        self.assertEqual(
            subtasks[0]["subtask_id"],
            "T001-S01"
        )

        self.assertEqual(
            subtasks[1]["depends_on"],
            ["T001-S01"]
        )

        self.assertEqual(
            subtasks[-1]["acceptance_criteria"],
            criteria
        )

        self.assertTrue(
            all("required_roles" in task for task in subtasks)
        )


if __name__ == "__main__":
    unittest.main()
