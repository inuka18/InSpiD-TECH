import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import unittest

from nlp.domain_configuration_v17 import (
    load_domain_profile,
    validate_profile,
    resolve_action,
    get_available_roles,
    get_task_templates
)


class TestDomainConfigurationV17(unittest.TestCase):

    def test_load_generic_profile(self):
        profile = load_domain_profile("generic")
        self.assertEqual(profile["domain_id"], "generic")

    def test_load_healthcare_profile(self):
        profile = load_domain_profile("healthcare")
        self.assertEqual(profile["domain_id"], "healthcare")

    def test_healthcare_action_synonym(self):
        profile = load_domain_profile("healthcare")
        self.assertEqual(
            resolve_action("register", profile),
            "create"
        )

    def test_generic_action_synonym(self):
        profile = load_domain_profile("generic")
        self.assertEqual(
            resolve_action("build", profile),
            "create"
        )

    def test_unknown_action(self):
        profile = load_domain_profile("generic")
        self.assertIsNone(
            resolve_action("unknown_action", profile)
        )

    def test_healthcare_roles(self):
        profile = load_domain_profile("healthcare")
        roles = get_available_roles(profile)

        self.assertIn(
            "Healthcare Backend Developer",
            roles
        )

    def test_task_templates(self):
        profile = load_domain_profile("healthcare")
        templates = get_task_templates("create", profile)

        self.assertGreater(len(templates), 0)

    def test_profile_validation(self):
        profile = load_domain_profile("generic")
        result = validate_profile(profile)

        self.assertTrue(result["valid"])

    def test_missing_profile(self):
        with self.assertRaises(FileNotFoundError):
            load_domain_profile("unknown_domain")


if __name__ == "__main__":
    unittest.main()
