import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.dynamic_task_generator import generate_dynamic_tasks


class TestDynamicTaskGenerator(unittest.TestCase):

    def test_user_management_generation(self):

        requirement = {
            "requirement_id": "REQ-101",
            "description": (
                "The system shall allow administrators "
                "to create employee accounts."
            ),
            "acceptance_criteria": [
                "Administrators can enter employee details.",
                "The system validates the information.",
                "The account is saved successfully."
            ],
            "priority": "High"
        }

        result = generate_dynamic_tasks(requirement)

        self.assertEqual(result["analysis_status"], "completed")
        self.assertGreater(result["generated_task_count"], 0)

        task = result["generated_tasks"][0]

        self.assertEqual(task["business_context"], "user_management")
        self.assertTrue(task["subtasks"])
        self.assertTrue(task["required_roles"])

    def test_payment_generation(self):

        requirement = {
            "requirement_id": "REQ-202",
            "description": (
            "The system shall process online payments."
            ),
            "acceptance_criteria": [
                "Customers can submit payment details.",
                "The system verifies payment results."
            ]
        }

        result = generate_dynamic_tasks(requirement)

        self.assertEqual(
            result["context_analysis"]["primary_context"],
            "payment"
        )

        self.assertGreater(result["generated_task_count"], 0)

    def test_image_upload_generation(self):

        requirement = {
            "requirement_id": "REQ-203",
            "description": (
                "Customers can upload profile pictures."
            ),
            "acceptance_criteria": [
                "The system validates image size.",
                "The uploaded image is displayed."
            ]
        }

        result = generate_dynamic_tasks(requirement)

        self.assertEqual(
            result["context_analysis"]["primary_context"],
            "image_management"
        )

        self.assertGreater(result["generated_task_count"], 0)

    def test_multiple_actions(self):

        requirement = {
            "requirement_id": "REQ-204",
            "description": (
                "The system shall generate monthly sales reports "
                "and display report results."
            ),
            "acceptance_criteria": [
                "The report is generated successfully.",
                "Users can view the report."
            ]
        }

        result = generate_dynamic_tasks(requirement)

        self.assertGreaterEqual(
            result["generated_task_count"],
            2
        )

    def test_project_role_configuration(self):

        requirement = {
            "requirement_id": "REQ-205",
            "description": (
                "The system shall generate monthly sales reports."
            ),
            "acceptance_criteria": []
        }

        project_config = {
            "roles": [
                "Backend Developer",
                "QA Engineer"
            ]
        }

        result = generate_dynamic_tasks(
            requirement,
            project_config
        )

        for task in result["generated_tasks"]:
            for role in task["required_roles"]:
                self.assertIn(
                    role,
                    project_config["roles"]
                )

    def test_general_requirement(self):

        requirement = {
            "requirement_id": "REQ-206",
            "description": (
                "The system shall perform an operation."
            ),
            "acceptance_criteria": []
        }

        result = generate_dynamic_tasks(requirement)

        self.assertIsInstance(
            result["generated_tasks"],
            list
        )


if __name__ == "__main__":
    unittest.main()
