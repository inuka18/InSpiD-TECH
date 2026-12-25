# Intelligent Task Engine migration map

Source: `D:\Requirement-to-Tasks\Requirements-To-Task-ML`  
Destination: `D:\InSpiD TECH\InSpiD-TECH\intelligent-task-engine`

## Migrated

| Source | Destination | Contents |
| --- | --- | --- |
| `nlp/` | `nlp/` | Requirement preprocessing/classification, task generation, decomposition, dependency analysis, and quality pipeline. Original module names and relative imports are retained. |
| Root Python scripts | Same filenames at destination root | API, task and duration inference, training, dataset generation, evaluation, duration project pipeline, and current standalone PM review workflows. |
| `data/*` files | `data/` | Requirement and duration training/evaluation data, task templates, schema/configuration, and sample requirements. |
| `domain_profiles/` | `domain_profiles/` | Generic, healthcare, finance, education, and ecommerce profiles. |
| `tests/` | `tests/` | Existing model and pipeline tests plus `test_api_inference.py` for the stateless FastAPI workflows. |
| `output/requirement_classifier_ml.pkl` | `output/requirement_classifier_ml.pkl` | Requirement classifier pipeline including its TF-IDF preprocessing and classifier. |
| `output/final_duration_estimation_model.pkl` | `output/final_duration_estimation_model.pkl` | Final duration regressor pipeline including its encoders and preprocessing. |
| `output/duration_estimation_model.pkl` and model metadata/reports | `output/` | Training artifact, duration metadata, and retained evaluation reports. The existing `output/` path is preserved because loaders and training scripts use it. |
| `requirements.txt`, `RESEARCH_METHODOLOGY.md` | Same filenames at destination root | Runtime/training dependencies and research methodology. |

## Excluded

- `venv/`, `__pycache__/`, bytecode, and temporary PM review output instances.
- `backup_resource_assignment_ml/`, `rule_based_resource_assignment.py`, `sample_team_members.csv`, and resource assignment reports or artifacts.
- Historical `*_backup.py`, `*_before_*.py`, `*_step6_backup.py`, and `preprocessing_before_ac_action_fix.py` snapshots.
- `initial_scheduling_engine.py`, which reads resource-assignment outputs and is not part of the two requested ML models.
- `data/mock_c1/`, which is not needed by either model and would imply a C1 integration fixture.

The source repository was read only during inspection and remains intact. No copied runtime code refers to its absolute path; the main repository uses `INTELLIGENT_TASK_ENGINE_URL` to reach the service.
