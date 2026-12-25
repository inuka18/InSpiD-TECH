import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import os
import numpy as np
import pandas as pd

np.random.seed(42)

TOTAL_RECORDS = 5000

TASK_TYPES = [
    "development",
    "testing",
    "ui_ux_design",
    "documentation",
    "bug_fixing",
    "deployment",
    "integration",
    "requirement_analysis"
]

COMPLEXITIES = ["low", "medium", "high"]
EXPERIENCE_LEVELS = ["junior", "mid", "senior"]
UNCERTAINTY_LEVELS = ["low", "medium", "high"]

STORY_POINTS = [1, 2, 3, 5, 8, 13]

TASK_MULTIPLIERS = {
    "development": 1.20,
    "testing": 0.95,
    "ui_ux_design": 1.10,
    "documentation": 0.75,
    "bug_fixing": 1.00,
    "deployment": 0.90,
    "integration": 1.25,
    "requirement_analysis": 0.95
}

COMPLEXITY_MULTIPLIERS = {
    "low": 0.75,
    "medium": 1.00,
    "high": 1.50
}

EXPERIENCE_MULTIPLIERS = {
    "junior": 1.25,
    "mid": 1.00,
    "senior": 0.85
}

UNCERTAINTY_MULTIPLIERS = {
    "low": 1.00,
    "medium": 1.15,
    "high": 1.35
}


def generate_record():

    task_type = np.random.choice(TASK_TYPES)

    complexity = np.random.choice(
        COMPLEXITIES,
        p=[0.35, 0.45, 0.20]
    )

    experience = np.random.choice(
        EXPERIENCE_LEVELS,
        p=[0.35, 0.40, 0.25]
    )

    uncertainty = np.random.choice(
        UNCERTAINTY_LEVELS,
        p=[0.40, 0.40, 0.20]
    )

    story_points = int(np.random.choice(STORY_POINTS))

    dependency_count = int(
        np.random.randint(0, 7)
    )

    skill_match = round(
        np.random.uniform(0.50, 1.00), 2
    )

    requirement_changes = int(
        np.random.choice([0, 1], p=[0.75, 0.25])
    )

    acceptance_criteria_count = int(
        np.random.randint(1, 9)
    )

    codebase_familiarity = round(
        np.random.uniform(0.30, 1.00), 2
    )

    # Base effort derived from story points.
    base_effort = story_points * 2.5

    # Apply task-related factors.
    effort = base_effort

    effort *= TASK_MULTIPLIERS[task_type]
    effort *= COMPLEXITY_MULTIPLIERS[complexity]
    effort *= EXPERIENCE_MULTIPLIERS[experience]
    effort *= UNCERTAINTY_MULTIPLIERS[uncertainty]

    # Skill suitability and codebase familiarity.
    effort *= (1.35 - 0.50 * skill_match)
    effort *= (1.20 - 0.25 * codebase_familiarity)

    # Additional effort factors.
    effort *= (1 + dependency_count * 0.035)
    effort *= (1 + requirement_changes * 0.15)

    effort += acceptance_criteria_count * 0.25

    # Add controlled variation.
    noise = np.random.normal(
        loc=0,
        scale=max(0.5, effort * 0.08)
    )

    simulated_effort_hours = max(
        0.5,
        round(effort + noise, 2)
    )

    return {
        "task_type": task_type,
        "complexity": complexity,
        "story_points": story_points,
        "dependency_count": dependency_count,
        "experience_level": experience,
        "skill_match": skill_match,
        "requirement_changes": requirement_changes,
        "acceptance_criteria_count": acceptance_criteria_count,
        "uncertainty_level": uncertainty,
        "codebase_familiarity": codebase_familiarity,
        "simulated_effort_hours": simulated_effort_hours
    }


def main():

    print("Generating Agile duration estimation dataset...")

    records = [
        generate_record()
        for _ in range(TOTAL_RECORDS)
    ]

    dataset = pd.DataFrame(records)

    os.makedirs("data", exist_ok=True)

    output_path = "duration-estimation/datasets/duration_estimation_dataset.csv"

    dataset.to_csv(
        output_path,
        index=False
    )

    print("\nDATASET GENERATED")
    print("=" * 45)

    print("Total records:", len(dataset))
    print("Total columns:", len(dataset.columns))

    print("\nTask type distribution:")
    print(dataset["task_type"].value_counts())

    print("\nEffort statistics:")
    print(dataset["simulated_effort_hours"].describe())

    print("\nFirst 10 records:")
    print(dataset.head(10).to_string(index=False))

    print("\nSaved to:", output_path)


if __name__ == "__main__":
    main()
