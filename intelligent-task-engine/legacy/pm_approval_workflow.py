import json
import math
import sys
from pathlib import Path
from datetime import datetime, timezone

BASE_DIR = Path(__file__).resolve().parents[1]
REVIEW_DIR = BASE_DIR / "output" / "pm_reviews"

PHASE_FILES = {
    "tasks": {
        "review": "01_pm_review_tasks.json",
        "approved": "01_approved_tasks.json"
    },
    "duration": {
        "review": "02_pm_review_duration.json",
        "approved": "02_approved_duration.json"
    }
}


def read_json(path):
    with open(path, "r", encoding="utf-8") as file:
        return json.load(file)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=4, ensure_ascii=False)


def get_project_folder(requirement_id):
    return REVIEW_DIR / requirement_id


def get_state_path(requirement_id):
    return get_project_folder(requirement_id) / "workflow_state.json"


def load_state(requirement_id):
    path = get_state_path(requirement_id)

    if path.exists():
        return read_json(path)

    return {
        "requirement_id": requirement_id,
        "phases": {},
        "approval_history": []
    }


def save_for_pm_review(requirement_id, phase, generated_data):
    if phase not in PHASE_FILES:
        raise ValueError(f"Unknown approval phase: {phase}")

    folder = get_project_folder(requirement_id)
    folder.mkdir(parents=True, exist_ok=True)

    review_file = folder / PHASE_FILES[phase]["review"]

    # Do not overwrite an existing PM review.
    # This protects any edits already made by the PM.
    if review_file.exists():
        print("\nExisting PM review file preserved:")
        print(review_file)
        return review_file

    # Create a separate copy for PM review.
    review_data = json.loads(json.dumps(generated_data))

    if phase == "duration":
        # Preserve original ML estimates for subtasks.
        for item in review_data.get("subtask_estimates", []):
            original = item.get("estimated_effort_hours")

            item["original_ml_estimate_hours"] = original
            item["pm_adjusted_estimate_hours"] = original
            item["approved_estimate_hours"] = None

        # Parent estimates are aggregated from their subtasks.
        for item in review_data.get("parent_task_estimates", []):
            original = item.get("estimated_effort_hours")

            item["original_ml_estimate_hours"] = original
            item["pm_adjusted_estimate_hours"] = original
            item["approved_estimate_hours"] = None

    # Save the editable PM review copy.
    write_json(review_file, review_data)

    state = load_state(requirement_id)

    state["phases"][phase] = {
        "status": "PENDING_PM_REVIEW",
        "review_file": str(review_file.relative_to(BASE_DIR)),
        "approved_file": None,
        "revision_number": 1,
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    write_json(get_state_path(requirement_id), state)

    print("\n" + "=" * 60)
    print("PM REVIEW REQUIRED")
    print("=" * 60)
    print("Phase:", phase)
    print("Status: PENDING_PM_REVIEW")
    print("Review file:", review_file)

    return review_file


def validate_tasks(backlog):
    errors = []

    parent_tasks = backlog.get("parent_tasks", [])
    subtasks = backlog.get("subtasks", [])
    dependencies = backlog.get("dependencies", [])

    if not parent_tasks:
        errors.append("No parent tasks were found.")

    if not subtasks:
        errors.append("No subtasks were found.")

    all_tasks = parent_tasks + subtasks
    task_ids = set()

    for task in all_tasks:
        task_id = task.get("task_id")

        if not task_id:
            errors.append("A task is missing task_id.")
            continue

        if task_id in task_ids:
            errors.append(f"Duplicate task ID: {task_id}")

        task_ids.add(task_id)

        if not task.get("task_name"):
            errors.append(f"{task_id} is missing task_name.")

        # -----------------------------------
        # Acceptance Criteria Validation
        # -----------------------------------

        suggested = task.get(
            "suggested_acceptance_criteria_ids", []
        )
        approved = task.get(
            "acceptance_criteria_ids", []
        )
        rejected = task.get(
            "rejected_acceptance_criteria_ids", []
        )

        criteria_fields = {
            "suggested_acceptance_criteria_ids": suggested,
            "acceptance_criteria_ids": approved,
            "rejected_acceptance_criteria_ids": rejected
        }

        valid_fields = {}

        for field_name, values in criteria_fields.items():

            if not isinstance(values, list):
                errors.append(
                    f"{task_id}: {field_name} must be a list."
                )
                valid_fields[field_name] = []
                continue

            valid_fields[field_name] = values

            seen = set()

            for criterion_id in values:

                if not isinstance(criterion_id, str) or not criterion_id.strip():
                    errors.append(
                        f"{task_id}: Invalid criterion ID in {field_name}."
                    )
                    continue

                if criterion_id in seen:
                    errors.append(
                        f"{task_id}: Duplicate criterion ID "
                        f"{criterion_id} in {field_name}."
                    )

                seen.add(criterion_id)

        suggested = valid_fields[
            "suggested_acceptance_criteria_ids"
        ]
        approved = valid_fields[
            "acceptance_criteria_ids"
        ]
        rejected = valid_fields[
            "rejected_acceptance_criteria_ids"
        ]

        # Approved IDs must be suggested.
        for criterion_id in approved:
            if criterion_id not in suggested:
                errors.append(
                    f"{task_id}: Approved criterion {criterion_id} "
                    "was not suggested for this task."
                )

        # Rejected IDs must be suggested.
        for criterion_id in rejected:
            if criterion_id not in suggested:
                errors.append(
                    f"{task_id}: Rejected criterion {criterion_id} "
                    "was not suggested for this task."
                )

        # A criterion cannot be both approved and rejected.
        for criterion_id in approved:
            if criterion_id in rejected:
                errors.append(
                    f"{task_id}: Criterion {criterion_id} "
                    "cannot be both approved and rejected."
                )

    # -----------------------------------
    # Existing Dependency Validation
    # -----------------------------------

    for dependency in dependencies:
        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if predecessor not in task_ids:
            errors.append(
                f"Unknown dependency predecessor: {predecessor}"
            )

        if successor not in task_ids:
            errors.append(
                f"Unknown dependency successor: {successor}"
            )

    return errors


def validate_duration(duration_data, approved_tasks):
    errors = []

    estimates = duration_data.get("subtask_estimates", [])
    parent_estimates = duration_data.get("parent_task_estimates", [])

    parents = approved_tasks.get("parent_tasks", [])
    subtasks = approved_tasks.get("subtasks", [])

    # Expected executable task IDs.
    parent_ids_with_subtasks = {
        task.get("parent_task_id") for task in subtasks
    }

    expected_ids = {
        task.get("task_id")
        for task in subtasks
        if task.get("task_id")
    }

    for parent in parents:
        parent_id = parent.get("task_id")
        if parent_id not in parent_ids_with_subtasks:
            expected_ids.add(parent_id)

    actual_ids = set()

    for estimate in estimates:
        task_id = estimate.get("task_id")

        if not task_id:
            errors.append("An estimate is missing task_id.")
            continue

        if task_id in actual_ids:
            errors.append(f"Duplicate duration estimate: {task_id}")

        actual_ids.add(task_id)

        try:
            effort = float(
                estimate.get("pm_adjusted_estimate_hours")
            )

            if not math.isfinite(effort) or effort <= 0:
                errors.append(
                    f"{task_id} must have a finite PM-adjusted effort greater than zero."
                )

        except (TypeError, ValueError):
            errors.append(
                f"{task_id} has a missing or non-numeric PM-adjusted estimate."
            )

        # Ensure original ML prediction is preserved.
        try:
            original = float(
                estimate.get("original_ml_estimate_hours")
            )

            if not math.isfinite(original) or original <= 0:
                errors.append(
                    f"{task_id} has an invalid original ML estimate."
                )

        except (TypeError, ValueError):
            errors.append(
                f"{task_id} has a missing or invalid original ML estimate."
            )

    for task_id in sorted(expected_ids - actual_ids):
        errors.append(f"Missing duration estimate for {task_id}.")

    for task_id in sorted(actual_ids - expected_ids):
        errors.append(f"Unexpected duration estimate for {task_id}.")

    expected_parent_ids = {
        parent.get("task_id")
        for parent in parents
        if parent.get("task_id")
    }

    actual_parent_ids = {
        parent.get("task_id")
        for parent in parent_estimates
    }

    if expected_parent_ids != actual_parent_ids:
        errors.append(
            "Parent task estimates do not match approved parent tasks."
        )

    # Validate PM adjustment instructions.
    adjustments = duration_data.get("pm_duration_adjustments", {})

    if not isinstance(adjustments, dict):
        errors.append("pm_duration_adjustments must be an object.")
        return errors

    level = adjustments.get("adjustment_level", "subtask")
    target_id = adjustments.get("adjustment_target_id")

    if level not in {"subtask", "parent", "project"}:
        errors.append(
            "Adjustment level must be subtask, parent, or project."
        )
        return errors

    if level == "subtask":
        if target_id is not None and target_id not in expected_ids:
            errors.append(
                f"Unknown subtask adjustment target: {target_id}"
            )

    elif level == "parent":
        valid_parent_ids = {
            parent.get("task_id") for parent in parents
        }

        if target_id not in valid_parent_ids:
            errors.append(
                f"Unknown parent adjustment target: {target_id}"
            )

        else:
            target = next(
                (
                    item for item in parent_estimates
                    if item.get("task_id") == target_id
                ),
                None
            )

            if target is None:
                errors.append(
                    f"Missing parent estimate for {target_id}."
                )
            else:
                try:
                    value = float(target.get("estimated_effort_hours"))

                    if not math.isfinite(value) or value <= 0:
                        errors.append(
                            "Parent target duration must be finite and greater than zero."
                        )
                except (TypeError, ValueError):
                    errors.append(
                        "Parent target duration must be numeric."
                    )

    elif level == "project":
        target_id = adjustments.get("adjustment_target_id")

        if not target_id:
            errors.append("Project adjustment requires a target ID.")

        try:
            target_total = float(adjustments.get("target_total_hours"))

            if not math.isfinite(target_total) or target_total <= 0:
                errors.append(
                    "Project target duration must be finite and greater than zero."
                )

        except (TypeError, ValueError):
            errors.append(
                "Project target duration must be numeric."
            )

    return errors


def synchronize_parent_duration_totals(duration_data, approved_tasks):
    estimates = duration_data.get("subtask_estimates", [])
    parents = approved_tasks.get("parent_tasks", [])
    subtasks = approved_tasks.get("subtasks", [])

    parent_estimates = duration_data.get(
        "parent_task_estimates", []
    )

    estimate_by_id = {
        item["task_id"]: item for item in estimates
    }

    parent_by_id = {
        item["task_id"]: item for item in parent_estimates
    }

    adjustments = duration_data.get("pm_duration_adjustments", {})
    level = adjustments.get("adjustment_level", "subtask")
    target_id = adjustments.get("adjustment_target_id")

    # Read the PM-adjusted value without changing the original ML value.
    def get_pm_value(item):
        value = item.get("pm_adjusted_estimate_hours")

        if value is None:
            value = item.get("estimated_effort_hours")

        return float(value)

    # Update the working estimate and PM-adjusted value together.
    def set_pm_value(item, value):
        value = round(float(value), 2)

        item["pm_adjusted_estimate_hours"] = value
        item["estimated_effort_hours"] = value

    def get_children(parent_id):
        return [
            estimate_by_id[task["task_id"]]
            for task in subtasks
            if task.get("parent_task_id") == parent_id
            and task.get("task_id") in estimate_by_id
        ]

    # Use PM-adjusted values as the distribution weights.
    def distribute_total(items, target_total):
        if not items:
            raise ValueError(
                "Cannot distribute duration: no subtasks found."
            )

        target_total = float(target_total)

        if target_total <= 0:
            raise ValueError(
                "Target duration must be greater than zero."
            )

        current_values = [
            get_pm_value(item) for item in items
        ]

        current_sum = sum(current_values)

        if current_sum <= 0:
            raise ValueError(
                "Cannot distribute from zero effort."
            )

        remaining = round(target_total, 2)

        for index, item in enumerate(items):

            if index == len(items) - 1:
                new_value = remaining

            else:
                new_value = round(
                    target_total * current_values[index] / current_sum,
                    2
                )

                remaining = round(
                    remaining - new_value, 2
                )

            set_pm_value(item, new_value)

    # First synchronize all executable tasks from PM-adjusted values.
    for item in estimates:
        set_pm_value(item, get_pm_value(item))

    # SUBTASK adjustment:
    # Keep the PM's adjusted subtask duration.
    if level == "subtask":

        if target_id:
            if target_id not in estimate_by_id:
                raise ValueError(
                    f"Unknown subtask adjustment target: {target_id}"
                )

            target = estimate_by_id[target_id]
            set_pm_value(target, get_pm_value(target))

    # PARENT adjustment:
    # Distribute the PM's parent target across its subtasks.
    elif level == "parent":

        if target_id not in parent_by_id:
            raise ValueError(
                f"Unknown parent task ID: {target_id}"
            )

        target = parent_by_id[target_id]
        target_total = get_pm_value(target)

        children = get_children(target_id)

        distribute_total(children, target_total)

    # PROJECT adjustment:
    # Distribute the PM's project target across all executable tasks.
    elif level == "project":

        target_total = adjustments.get("target_total_hours")

        if target_total is None:
            raise ValueError(
                "Project adjustment requires target_total_hours."
            )

        distribute_total(estimates, target_total)

    else:
        raise ValueError(
            f"Unknown duration adjustment level: {level}"
        )

    # Recalculate parent totals from their subtasks.
    for parent in parents:

        parent_id = parent["task_id"]
        children = get_children(parent_id)

        if children:

            total = sum(
                get_pm_value(item)
                for item in children
            )

            method = "sum_of_subtask_estimates"

        else:

            direct = estimate_by_id.get(parent_id)

            total = (
                get_pm_value(direct)
                if direct else 0.0
            )

            method = "direct_executable_task_estimate"

        parent_result = parent_by_id.get(parent_id)

        if parent_result:

            parent_result["estimated_effort_hours"] = round(
                total, 2
            )

            parent_result["pm_adjusted_estimate_hours"] = round(
                total, 2
            )

            parent_result["subtask_count"] = len(children)

            parent_result["subtask_ids"] = [
                item["task_id"] for item in children
            ]

            parent_result["estimation_method"] = method

    # Recalculate the project total.
    duration_data["summary"]["total_estimated_effort_hours"] = round(
        sum(get_pm_value(item) for item in estimates),
        2
    )


def approve_phase(requirement_id, phase, approved_by):
    if phase not in PHASE_FILES:
        raise ValueError(f"Unknown approval phase: {phase}")

    state = load_state(requirement_id)
    phase_state = state["phases"].get(phase)

    if not phase_state:
        raise ValueError(
            f"No generated review data exists for phase: {phase}"
        )

    if phase_state["status"] != "PENDING_PM_REVIEW":
        raise ValueError(
            f"Cannot approve phase. Current status: "
            f"{phase_state['status']}"
        )

    folder = get_project_folder(requirement_id)

    review_file = folder / PHASE_FILES[phase]["review"]
    approved_file = folder / PHASE_FILES[phase]["approved"]

    if not review_file.exists():
        raise FileNotFoundError(
            f"PM review file not found: {review_file}"
        )

    reviewed_data = read_json(review_file)

    if phase == "tasks":
        errors = validate_tasks(reviewed_data)

    elif phase == "duration":

        approved_tasks = get_approved_data(
            requirement_id,
            "tasks"
        )

        errors = validate_duration(
            reviewed_data,
            approved_tasks
        )

        if not errors:
            synchronize_parent_duration_totals(
                reviewed_data,
                approved_tasks
            )

        # Store final PM-approved estimates separately.
        if not errors:

            for item in reviewed_data.get(
                "subtask_estimates", []
            ):
                final_value = float(
                    item["pm_adjusted_estimate_hours"]
                )

                item["approved_estimate_hours"] = round(
                    final_value, 2
                )

                item["estimated_effort_hours"] = round(
                    final_value, 2
                )

            for item in reviewed_data.get(
                "parent_task_estimates", []
            ):
                final_value = float(
                    item["pm_adjusted_estimate_hours"]
                )

                item["approved_estimate_hours"] = round(
                    final_value, 2
                )

                item["estimated_effort_hours"] = round(
                    final_value, 2
                )

            # Final consistency validation.
            for item in reviewed_data.get(
                "subtask_estimates", []
            ):
                if round(
                    item["approved_estimate_hours"], 2
                ) != round(
                    item["pm_adjusted_estimate_hours"], 2
                ):
                    raise ValueError(
                        f"Approved estimate mismatch: "
                        f"{item['task_id']}"
                    )

            for item in reviewed_data.get(
                "parent_task_estimates", []
            ):
                if round(
                    item["approved_estimate_hours"], 2
                ) != round(
                    item["pm_adjusted_estimate_hours"], 2
                ):
                    raise ValueError(
                        f"Approved parent estimate mismatch: "
                        f"{item['task_id']}"
                    )
            reviewed_data["approval_details"] = {
                "status": "APPROVED",
                "approved_by": approved_by,
                "approved_at": datetime.now(
                    timezone.utc
                ).isoformat()
            }

    else:
        errors = ["Unsupported approval phase."]

    if errors:
        phase_label = phase.upper()

        print(f"\n{phase_label} VALIDATION FAILED:")

        for error in errors:
            print("-", error)

        raise ValueError(
            "Fix the errors in the PM review file before approval."
        )

    approved_at = datetime.now(timezone.utc).isoformat()

    # Save the approved version separately.
    write_json(approved_file, reviewed_data)

    phase_state["status"] = "APPROVED"

    phase_state["approved_file"] = str(
        approved_file.relative_to(BASE_DIR)
    )

    phase_state["approved_by"] = approved_by
    phase_state["approved_at"] = approved_at

    state["approval_history"].append({
        "phase": phase,
        "action": "APPROVED",
        "approved_by": approved_by,
        "approved_at": approved_at
    })

    write_json(get_state_path(requirement_id), state)

    print("\n" + "=" * 60)
    print("PM APPROVAL SUCCESSFUL")
    print("=" * 60)
    print("Requirement:", requirement_id)
    print("Phase:", phase)
    print("Approved by:", approved_by)
    print("Approved file:", approved_file)


def get_approved_data(requirement_id, phase):
    state = load_state(requirement_id)
    phase_state = state["phases"].get(phase)

    if not phase_state or phase_state["status"] != "APPROVED":
        raise PermissionError(
            f"Phase '{phase}' has not been approved by the PM. "
            "The next phase cannot run."
        )

    approved_file = BASE_DIR / phase_state["approved_file"]

    if not approved_file.exists():
        raise FileNotFoundError(
            "Approved phase file is missing."
        )

    return read_json(approved_file)


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(
            "Usage: python pm_approval_workflow.py "
            "approve REQUIREMENT_ID PHASE PM_NAME"
        )
        sys.exit(1)

    action = sys.argv[1].lower()
    requirement_id = sys.argv[2]
    phase = sys.argv[3]

    if action == "approve":
        if len(sys.argv) < 5:
            print("Please provide the PM name.")
            sys.exit(1)

        approve_phase(
            requirement_id,
            phase,
            sys.argv[4]
        )
    else:
        print("Unknown action:", action)





