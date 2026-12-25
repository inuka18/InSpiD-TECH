import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.advanced_dependency_analyzer import (
    analyze_advanced_dependencies
)


class AdvancedDependencyAnalyzerTests(unittest.TestCase):

    def test_create_account_before_assign_role(self):

        tasks = [
            {
                "task_id": "T001",
                "task_name": "Develop employee accounts creation functionality",
                "description": "Create employee accounts",
                "source_action": "create"
            },
            {
                "task_id": "T002",
                "task_name": "Develop user roles assignment functionality",
                "description": "Assign user roles to employee accounts",
                "source_action": "assign"
            }
        ]

        result = analyze_advanced_dependencies(tasks)

        self.assertTrue(result["success"])
        self.assertEqual(
            len(result["inferred_dependencies"]), 1
        )

        dependency = result["inferred_dependencies"][0]

        self.assertEqual(dependency["predecessor"], "T001")
        self.assertEqual(dependency["successor"], "T002")
        self.assertEqual(dependency["dependency_type"], "FS")

    def test_generate_report_before_display_results(self):

        tasks = [
            {
                "task_id": "T001",
                "task_name": "Generate monthly sales reports",
                "description": "Generate monthly sales reports",
                "source_action": "generate"
            },
            {
                "task_id": "T002",
                "task_name": "Display report results",
                "description": "Display generated report results",
                "source_action": "display"
            }
        ]

        result = analyze_advanced_dependencies(tasks)

        self.assertEqual(
            len(result["inferred_dependencies"]), 1
        )

        self.assertEqual(
            result["inferred_dependencies"][0]["predecessor"],
            "T001"
        )

        self.assertEqual(
            result["inferred_dependencies"][0]["successor"],
            "T002"
        )

    def test_upload_and_update_are_independent(self):

        tasks = [
            {
                "task_id": "T001",
                "task_name": "Upload profile pictures",
                "description": "Upload customer profile pictures",
                "source_action": "upload"
            },
            {
                "task_id": "T002",
                "task_name": "Update personal information",
                "description": "Update customer personal information",
                "source_action": "update"
            }
        ]

        result = analyze_advanced_dependencies(tasks)

        self.assertEqual(
            result["inferred_dependencies"], []
        )

    def test_approve_and_reject_are_alternatives(self):

        tasks = [
            {
                "task_id": "T001",
                "task_name": "Approve employee leave requests",
                "description": "Approve employee leave requests",
                "source_action": "approve"
            },
            {
                "task_id": "T002",
                "task_name": "Reject employee leave requests",
                "description": "Reject employee leave requests",
                "source_action": "reject"
            }
        ]

        result = analyze_advanced_dependencies(tasks)

        self.assertEqual(
            result["inferred_dependencies"], []
        )

    def test_preserves_existing_dependencies(self):

        tasks = [
            {
                "task_id": "T001",
                "task_name": "Send verification email",
                "source_action": "send"
            },
            {
                "task_id": "T002",
                "task_name": "Verify email address",
                "source_action": "verify"
            }
        ]

        existing = [
            {
                "predecessor": "T001",
                "successor": "T002",
                "dependency_type": "FS",
                "confidence": 0.95,
                "reason": "Explicit After relationship"
            }
        ]

        result = analyze_advanced_dependencies(
            tasks,
            existing_dependencies=existing
        )

        self.assertEqual(
            len(result["all_dependencies"]), 1
        )

        self.assertEqual(
            result["all_dependencies"][0]["predecessor"],
            "T001"
        )


if __name__ == "__main__":
    unittest.main()
