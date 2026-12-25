
import json
from pathlib import Path
from datetime import datetime, timezone

from pm_approval_workflow import (
    load_state,
    get_state_path,
    get_project_folder,
    validate_duration,
    get_approved_data
)

REQUIREMENT_ID = "REQ-101"
PHASE = "duration"

folder = get_project_folder(REQUIREMENT_ID)

review_file = folder / "02_pm_review_duration.json"
approved_file = folder / "02_approved_duration.json"
revision_1_backup = folder / "02_approved_duration_revision_1.json"

# Safety checks.
if not review_file.exists():
    raise FileNotFoundError("PM review file not found.")

if not approved_file.exists():
    raise FileNotFoundError("Previous approved file not found.")

if not revision_1_backup.exists():
    raise FileNotFoundError("Revision 1 backup not found.")

state = load_state(REQUIREMENT_ID)
phase_state = state["phases"][PHASE]

if phase_state["status"] != "APPROVED":
    raise ValueError("Duration phase is not currently APPROVED.")

# Validate the corrected PM review before reopening.
with open(review_file, "r", encoding="utf-8-sig") as file:
    review_data = json.load(file)

approved_tasks = get_approved_data(REQUIREMENT_ID, "tasks")

errors = validate_duration(review_data, approved_tasks)

if errors:
    raise ValueError(f"Duration validation failed: {errors}")

# Verify all totals are consistent.
subtask_total = round(
    sum(x["estimated_effort_hours"]
        for x in review_data["subtask_estimates"]),
    2
)

parent_total = round(
    sum(x["estimated_effort_hours"]
        for x in review_data["parent_task_estimates"]),
    2
)

summary_total = round(
    review_data["summary"]["total_estimated_effort_hours"],
    2
)

if not (subtask_total == parent_total == summary_total):
    raise ValueError("Duration totals are inconsistent.")

# Preserve the previous approval information.
previous_approval = {
    "revision_number": phase_state["revision_number"],
    "approved_file": str(revision_1_backup.relative_to(folder)),
    "approved_by": phase_state.get("approved_by"),
    "approved_at": phase_state.get("approved_at")
}

# Reopen as revision 2.
phase_state["previous_approval"] = previous_approval
phase_state["status"] = "PENDING_PM_REVIEW"
phase_state["revision_number"] = 2
phase_state["approved_file"] = None
phase_state.pop("approved_by", None)
phase_state.pop("approved_at", None)
phase_state["reopened_at"] = datetime.now(
    timezone.utc
).isoformat()

state["approval_history"].append({
    "phase": PHASE,
    "action": "REOPENED_FOR_REVISION",
    "revision_number": 2,
    "reason": "Corrected duration estimates and synchronized totals"
})

with open(
    get_state_path(REQUIREMENT_ID),
    "w",
    encoding="utf-8"
) as file:
    json.dump(state, file, indent=4)

print("DURATION REVIEW REOPENED")
print("Revision:", phase_state["revision_number"])
print("Status:", phase_state["status"])
print("Subtask total:", subtask_total)
print("Parent total:", parent_total)
print("Project total:", summary_total)
print("Revision 1 backup preserved:", revision_1_backup.exists())
