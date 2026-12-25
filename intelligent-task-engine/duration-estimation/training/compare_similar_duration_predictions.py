import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
import joblib

df = pd.read_csv("duration-estimation/datasets/duration_estimation_dataset.csv")
model = joblib.load("duration-estimation/models/duration_estimation_model.pkl")

similar = df[
    (df["task_type"] == "documentation") &
    (df["complexity"] == "low") &
    (df["story_points"] == 2)
].copy()

feature_columns = [
    "task_type",
    "complexity",
    "story_points",
    "dependency_count",
    "experience_level",
    "skill_match",
    "requirement_changes",
    "acceptance_criteria_count",
    "uncertainty_level",
    "codebase_familiarity"
]

similar["predicted_effort"] = model.predict(
    similar[feature_columns]
)

print("\nSIMILAR TASK PREDICTION ANALYSIS")
print("=" * 55)

print("\nActual synthetic effort:")
print(similar["simulated_effort_hours"].describe())

print("\nModel predictions:")
print(similar["predicted_effort"].describe())

print("\nPrediction errors:")
similar["error"] = (
    similar["predicted_effort"] -
    similar["simulated_effort_hours"]
)

print("MAE:", round(similar["error"].abs().mean(), 3))
print("Average error:", round(similar["error"].mean(), 3))

print("\nLargest prediction errors:")
print(
    similar.reindex(
        similar["error"].abs().sort_values(
            ascending=False
        ).index
    )[[
        "experience_level",
        "skill_match",
        "codebase_familiarity",
        "simulated_effort_hours",
        "predicted_effort",
        "error"
    ]].head(10).to_string(index=False)
)

print("\nCOMPARISON COMPLETED")
