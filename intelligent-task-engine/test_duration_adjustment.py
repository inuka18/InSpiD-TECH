import json
from pathlib import Path

from pm_approval_workflow import (
    synchronize_parent_duration_totals,
    get_approved_data
)

BASE_DIR = Path(__file__).resolve().parent

review_file = (
    BASE_DIR / "output" / "pm_reviews" / "REQ-101"
    / "02_pm_review_duration.json"
)

with open(review_file, "r", encoding="utf-8-sig") as file:
    duration_data = json.load(file)

approved_tasks = get_approved_data("REQ-101", "tasks")

# Preserve original ML estimates before synchronization.
original_ml_before = {
    item["task_id"]: item["original_ml_estimate_hours"]
    for item in duration_data["subtask_estimates"]
}
original_parent_ml_before = {
    item["task_id"]: item["original_ml_estimate_hours"]
    for item in duration_data["parent_task_estimates"]
}
# Configure project-level adjustment.
duration_data["pm_duration_adjustments"] = {
    "adjustment_level": "project",
    "adjustment_target_id": "REQ-101",
    "target_total_hours": 220.0
}

print("\nBEFORE SYNCHRONIZATION")
print("PM project target: 220 hours")

synchronize_parent_duration_totals(
    duration_data,
    approved_tasks
)

print("\nAFTER SYNCHRONIZATION")

for parent in duration_data["parent_task_estimates"]:
    print(
        parent["task_id"],
        parent["estimated_effort_hours"],
        "hours"
    )

print("\nPROJECT TOTAL:")
print(duration_data["summary"]["total_estimated_effort_hours"])

print("\nSUBTASK TOTAL:")
print(
    sum(
        item["estimated_effort_hours"]
        for item in duration_data["subtask_estimates"]
    )
)



# Verify original ML estimates remain unchanged.
original_ml_after = {
    item["task_id"]: item["original_ml_estimate_hours"]
    for item in duration_data["subtask_estimates"]
}

original_parent_ml_after = {
    item["task_id"]: item["original_ml_estimate_hours"]
    for item in duration_data["parent_task_estimates"]
}

print("\nORIGINAL ML ESTIMATE PRESERVATION:")

print(
    "Subtask ML estimates preserved:",
    original_ml_before == original_ml_after
)

print(
    "Parent ML estimates preserved:",
    original_parent_ml_before == original_parent_ml_after
)
