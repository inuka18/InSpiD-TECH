import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

import unittest
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api import app


class IntelligentTaskEngineInferenceApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])

    def test_task_generation_and_approved_duration_inference(self):
        requirement = {
            "requirement_id": "MIGRATION-API-TEST",
            "description": "An administrator can create an account and assign a role.",
            "acceptance_criteria": [
                {"criterion_id": "AC-01", "description": "An administrator can create an account."}
            ],
            "domain_id": "generic",
        }
        generated_response = self.client.post(
            "/ml/requirements/generate-tasks",
            json=requirement,
        )
        self.assertEqual(generated_response.status_code, 200, generated_response.text)
        generated = generated_response.json()["result"]
        self.assertTrue(generated["generated_tasks"])

        parents = generated["generated_tasks"]
        subtasks = [
            {
                **child,
                "task_id": child.get("subtask_id", child.get("task_id")),
                "parent_task_id": parent.get("task_id"),
            }
            for parent in parents
            for child in parent.get("subtasks", [])
        ]
        duration_response = self.client.post(
            "/ml/requirements/estimate-durations",
            json={
                **requirement,
                "approved_tasks": {
                    "parent_tasks": parents,
                    "subtasks": subtasks,
                    "dependencies": generated.get("final_dependencies", []),
                },
            },
        )
        self.assertEqual(duration_response.status_code, 200, duration_response.text)
        estimates = duration_response.json()["result"]["subtask_estimates"]
        self.assertGreater(len(estimates), 0)
        self.assertTrue(all(item["estimated_effort_hours"] > 0 for item in estimates))


if __name__ == "__main__":
    unittest.main()
