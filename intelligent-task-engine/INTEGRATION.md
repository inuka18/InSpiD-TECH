# Intelligent Task Engine backend integration

Run the FastAPI service from this directory with `uvicorn api.main:app --host 127.0.0.1 --port 8001`. Set `INTELLIGENT_TASK_ENGINE_URL` for the Node backend when the service is not at its local default (`http://127.0.0.1:8001`). The Docker Compose backend defaults to `http://host.docker.internal:8001` so it can call a service running on the host. This setting is separate from `AI_SERVICE_URL`; the existing ai-service client remains unchanged.

The Node backend owns the authenticated project-scoped workflow:

1. A PM calls `POST /api/v1/projects/{projectId}/intelligent-task-engine/requirements/{reqId}/tasks/generate` with the requirement title and description. The route calls FastAPI, then persists executable tasks in the existing `schedule_tasks` collection with task approval pending.
2. A PM approves each generated task through the existing `/schedule/tasks/{taskId}/approval` route.
3. A PM calls `POST /api/v1/projects/{projectId}/intelligent-task-engine/requirements/{reqId}/tasks/estimate-durations`. The backend checks task approvals, sends those approved tasks to FastAPI, and stores the original model estimates in `schedule_tasks` with duration approval pending.
4. A PM approves each estimate through `/schedule/tasks/{taskId}/duration-approval`. Existing schedule preview and apply routes continue to require current task and duration approvals.

Both generation and estimation accept an optional body:

```json
{
  "title": "Account access",
  "description": "An administrator can create and manage user accounts.",
  "acceptanceCriteria": [{ "criterion_id": "AC-01", "description": "The user can sign in." }],
  "projectConfig": { "domain_id": "generic" },
  "domainId": "generic",
  "minConfidence": 0.8
}
```

The FastAPI `/ml/...` endpoints are inference-only. They do not create or approve MongoDB records and do not connect to C1 data. The standalone file-based endpoints and approval scripts remain available for independent research and development.
