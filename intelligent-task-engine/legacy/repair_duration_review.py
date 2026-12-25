import json
from pathlib import Path

from pm_approval_workflow import (
    synchronize_parent_duration_totals,
    get_approved_data
)

BASE_DIR = Path(__file__).resolve().parents[1]

review_file = (
    BASE_DIR
    / "output"
    / "pm_reviews"
    / "REQ-101"
    / "02_pm_review_duration.json"
)

backup_file = review_file.with_name(
    "02_pm_review_duration_before_repair.json"
)

# Load the existing PM review.
with open(review_file, "r", encoding="utf-8-sig") as file:
    duration_data = json.load(file)

# Preserve the current PM review before modifying it.
if not backup_file.exists():
    with open(backup_file, "w", encoding="utf-8") as file:
        json.dump(duration_data, file, indent=4)

# Load approved tasks.
approved_tasks = get_approved_data("REQ-101", "tasks")

# Synchronize using the existing saved subtask adjustment.
synchronize_parent_duration_totals(
    duration_data,
    approved_tasks
)

# Save the corrected PM review.
with open(review_file, "w", encoding="utf-8") as file:
    json.dump(duration_data, file, indent=4)

print("DURATION REVIEW REPAIRED")

for parent in duration_data["parent_task_estimates"]:
    print(
        parent["task_id"],
        parent["estimated_effort_hours"],
        "hours"
    )

print(
    "Project total:",
    duration_data["summary"]["total_estimated_effort_hours"]
)

print("Backup:", backup_file)