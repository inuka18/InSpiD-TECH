import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.context_analyzer import (
    identify_context,
    analyze_requirement_context
)


class TestContextAnalyzer(unittest.TestCase):

    def test_image_context(self):

        result = identify_context(
            "Customers can upload profile pictures"
        )

        self.assertEqual(
            result["primary_context"],
            "image_management"
        )

    def test_reporting_context(self):

        result = identify_context(
            "Generate monthly sales reports"
        )

        self.assertEqual(
            result["primary_context"],
            "reporting"
        )

    def test_payment_context(self):

        result = identify_context(
            "Customers can make online payments"
        )

        self.assertEqual(
            result["primary_context"],
            "payment"
        )

    def test_notification_context(self):

        result = identify_context(
            "Send email notifications to customers"
        )

        self.assertEqual(
            result["primary_context"],
            "notification"
        )

    def test_multiple_contexts(self):

        result = identify_context(
            "Upload customer profile pictures and "
            "send email notifications"
        )

        self.assertIn(
            "image_management",
            result["all_contexts"]
        )

        self.assertIn(
            "notification",
            result["all_contexts"]
        )

    def test_general_context(self):

        result = identify_context(
            "The system shall perform an operation"
        )

        self.assertEqual(
            result["primary_context"],
            "general"
        )

    def test_complete_analysis(self):

        requirement = {
            "requirement_id": "REQ-201",

            "description": (
                "The system shall allow customers "
                "to upload profile pictures."
            ),

            "acceptance_criteria": [
                "Customers can select an image.",
                "The system validates image size.",
                "The uploaded image is displayed."
            ]
        }

        result = analyze_requirement_context(requirement)

        self.assertEqual(
            result["requirement_id"],
            "REQ-201"
        )

        self.assertEqual(
            result["analysis_status"],
            "completed"
        )

        self.assertTrue(
            len(result["action_analysis"]) > 0
        )


if __name__ == "__main__":
    unittest.main()
