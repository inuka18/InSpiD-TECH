import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
import joblib

df = pd.read_csv("duration-estimation/datasets/duration_estimation_dataset.csv")
model = joblib.load("duration-estimation/models/duration_estimation_model.pkl")

# Reproduce the documentation task
task = pd.DataFrame([{
    "task_type": "documentation",
    "complexity": "low",
    "story_points": 2,
    "dependency_count": 0,
    "experience_level": "senior",
    "skill_match": 0.95,
    "requirement_changes": 0,
    "acceptance_criteria_count": 2,
    "uncertainty_level": "low",
    "codebase_familiarity": 0.90
}])

prediction = model.predict(task)[0]

print("\nPREDICTION DIAGNOSTIC")
print("=" * 50)

print("Model prediction:", round(prediction, 2), "hours")
print("Dataset minimum:", df["simulated_effort_hours"].min())
print("Dataset maximum:", df["simulated_effort_hours"].max())

# Find matching task type and complexity
similar = df[
    (df["task_type"] == "documentation") &
    (df["complexity"] == "low") &
    (df["story_points"] == 2)
]

print("\nSimilar documentation tasks:")
print("Matching records:", len(similar))

if not similar.empty:
    print(
        similar["simulated_effort_hours"].describe()
    )

    print("\nFirst 10 matching records:")
    print(
        similar.head(10).to_string(index=False)
    )

print("\nDIAGNOSTIC COMPLETED")
