import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.subtask_dependency_builder import build_subtask_dependency_result


class AccountCreationDependencyRuleTests(unittest.TestCase):

    def test_registration_ui_and_api_are_independent_but_both_precede_testing(self):
        subtasks = [
            {
                "task_id": f"T001-S{index:02d}",
                "parent_task_id": "T001",
                "source_action": "create",
                "identified_context": "account",
                "requirement_id": "REQ-TEST"
            }
            for index in range(1, 7)
        ]

        result = build_subtask_dependency_result(subtasks)
        parent_result = result["parent_results"][0]
        edges = {
            (dependency["predecessor"], dependency["successor"])
            for dependency in result["dependencies"]
        }
        parallel_groups = [
            set(group)
            for group in parent_result["parallel_candidates"]
        ]

        self.assertNotIn(("T001-S01", "T001-S02"), edges)
        self.assertNotIn(("T001-S02", "T001-S01"), edges)
        self.assertIn({"T001-S01", "T001-S02"}, parallel_groups)
        self.assertIn(("T001-S01", "T001-S06"), edges)
        self.assertIn(("T001-S05", "T001-S06"), edges)


if __name__ == "__main__":
    unittest.main()
