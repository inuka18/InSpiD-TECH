# Intelligent Task Engine

This folder contains the requirement-to-task pipeline, the duration estimator, their training data and artifacts, and the FastAPI inference service. The Node backend calls this service for inference and remains responsible for project access, MongoDB task persistence, PM approvals, and schedule generation.

## Run locally

From this directory, create a Python environment and install the dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m spacy download en_core_web_sm
uvicorn api:app --host 127.0.0.1 --port 8001
```

The Intelligent Task Engine exposes `/health`, `/ml/requirements/generate-tasks`, and `/ml/requirements/estimate-durations`. The existing `/api/requirements/generate-tasks` endpoint and file-based PM workflow remain available for standalone development. The `/ml` endpoints do not write PM decisions or project data to disk.

## Retraining

Run commands from this directory so the source training scripts resolve their `data/` and `output/` paths:

```powershell
python train_requirement_classifier.py
python train_duration_model.py
python finalize_duration_model.py
```

The classification script writes `output/requirement_classifier_ml.pkl`. Duration inference uses `output/final_duration_estimation_model.pkl` and `output/duration_model_metadata.json`; `finalize_duration_model.py` regenerates those files from `data/duration_estimation_dataset.csv`.

## Main contents

- `nlp/`: text preprocessing, classification, task generation, decomposition, dependency analysis, and quality modules.
- `data/`: training/evaluation datasets, schemas, task templates, and sample requirements.
- `domain_profiles/`: supported domain configuration.
- `output/`: trained model artifacts and retained evaluation reports. Runtime files are ignored by Git.
- `tests/`: migrated model and pipeline tests.
- `pm_approval_workflow.py`: standalone file-backed approval implementation. The integrated backend uses its existing MongoDB PM task and duration approvals.

The model artifacts use pickle/joblib. Install a compatible scikit-learn version from `requirements.txt` before loading them; retraining regenerates artifacts in the active environment.
