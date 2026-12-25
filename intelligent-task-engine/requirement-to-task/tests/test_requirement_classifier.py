import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.requirement_classifier import classify_requirement


class TestRequirementClassifier(unittest.TestCase):

    def test_security(self):
        result = classify_requirement(
            "The system shall encrypt sensitive employee information."
        )
        self.assertEqual(result["category"], "security")

    def test_performance(self):
        result = classify_requirement(
            "The system shall generate reports within 2 seconds."
        )
        self.assertEqual(result["category"], "performance")

    def test_integration(self):
        result = classify_requirement(
            "The system shall integrate with an external payment gateway."
        )
        self.assertEqual(result["category"], "integration")

    def test_usability(self):
        result = classify_requirement(
            "The application shall provide an accessible user interface."
        )
        self.assertEqual(result["category"], "usability")

    def test_availability(self):
        result = classify_requirement(
            "The system shall maintain 99.9% availability."
        )
        self.assertEqual(result["category"], "availability")

    def test_functional(self):
        result = classify_requirement(
            "The system shall create employee accounts."
        )
        self.assertEqual(result["category"], "functional")

    def test_reporting_subcategory(self):
        result = classify_requirement(
            "The system shall generate monthly sales reports."
        )
        self.assertEqual(result["subcategory"], "reporting")

    def test_empty_requirement(self):
        with self.assertRaises(ValueError):
            classify_requirement("")


if __name__ == "__main__":
    unittest.main()
