# Intelligent Task Engine migration map

The Python engine is organized by model responsibility. The existing project-scoped Node backend remains the owner of task persistence, PM task approval, PM duration approval, and schedule planning.

| Previous location | Current location | Contents |
| --- | --- | --- |
| `nlp/` | `requirement-to-task/preprocessing/nlp/` | Requirement analysis, acceptance criteria processing, task and subtask generation, dependency analysis, and quality checks. |
| Requirement training and evaluation scripts | `requirement-to-task/training/` | Classifier training, dataset preparation, comparison, and evaluation. |
| Requirement data, task templates, and domain profiles | `requirement-to-task/datasets/` and `requirement-to-task/schemas/` | Training data, samples, schemas, templates, project configuration, and domain profiles. |
| Requirement classifier artifacts and reports | `requirement-to-task/models/` | Classifier model and evaluation outputs. |
| Duration training and evaluation scripts | `duration-estimation/training/` | Independent duration model training, dataset creation, and evaluation. |
| Duration inference pipeline | `duration-estimation/inference/` | Person-hour inference from PM-approved task breakdowns. |
| Duration dataset and artifacts | `duration-estimation/datasets/` and `duration-estimation/models/` | Duration training data, trained models, metadata, and evaluation outputs. |
| Python inference API | `api/main.py` | Existing FastAPI routes; launch with `uvicorn api.main:app`. |
| File-backed PM approval/revision utilities | `legacy/` | Standalone development workflow retained for compatibility; not used for integrated C3 approval. |
| Node PM task and duration approvals | Existing `../backend/src/modules/schedule/` | MongoDB-backed approval APIs and history; not duplicated in Python. |

The top-level `nlp` and `pm_approval_workflow.py` compatibility modules preserve existing standalone imports. The original source ML development repository was not changed by this migration.
