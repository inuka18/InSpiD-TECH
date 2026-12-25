import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import joblib
import pandas as pd

MODEL_PATH = "duration-estimation/models/duration_estimation_model.pkl"

model = joblib.load(MODEL_PATH)

# Example new Agile tasks
new_tasks = pd.DataFrame([
    {
        "task_type": "development",
        "complexity": "high",
        "story_points": 8,
        "dependency_count": 3,
        "experience_level": "mid",
        "skill_match": 0.90,
        "requirement_changes": 0,
        "acceptance_criteria_count": 5,
        "uncertainty_level": "medium",
        "codebase_familiarity": 0.80
    },
    {
        "task_type": "testing",
        "complexity": "medium",
        "story_points": 5,
        "dependency_count": 2,
        "experience_level": "junior",
        "skill_match": 0.75,
        "requirement_changes": 1,
        "acceptance_criteria_count": 4,
        "uncertainty_level": "high",
        "codebase_familiarity": 0.50
    },
    {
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
    }
])

predictions = model.predict(new_tasks)

print("\nNEW AGILE TASK EFFORT PREDICTIONS")
print("=" * 55)

for index, prediction in enumerate(predictions):

    task = new_tasks.iloc[index]

    print(f"\nTask {index + 1}")
    print("Task Type:", task["task_type"])
    print("Complexity:", task["complexity"])
    print("Story Points:", task["story_points"])

    print(
        "Predicted Effort:",
        round(prediction, 2),
        "hours"
    )

    print(
        "Equivalent 8-hour resource days:",
        round(prediction / 8, 2)
    )

print("\nPREDICTION TEST COMPLETED")
