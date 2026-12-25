
import json
import math
from pathlib import Path
from datetime import datetime, timezone

BASE_DIR = Path(__file__).resolve().parents[1]

PROJECT_DIR = (
    BASE_DIR / "output" / "projects" / "PROJECT-001"
)

ESTIMATES_FILE = (
    PROJECT_DIR / "project_duration_estimates.json"
)

REVIEW_FILE = (
    PROJECT_DIR / "project_pm_review_duration.json"
)


def read_json(path):
    with open(path, "r", encoding="utf-8-sig") as file:
        return json.load(file)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as file:
        json.dump(
            data,
            file,
            indent=4,
            ensure_ascii=False
        )


def prepare_project_duration_review():

    if not ESTIMATES_FILE.exists():
        raise FileNotFoundError(
            f"Project estimates not found: {ESTIMATES_FILE}"
        )

    # Never overwrite an existing PM review.
    if REVIEW_FILE.exists():
        print("Existing project PM review preserved:")
        print(REVIEW_FILE)
        return

    data = read_json(ESTIMATES_FILE)

    if data.get("success") is not True:
        raise ValueError("Project duration estimation was not successful.")

    if data.get("project_id") != "PROJECT-001":
        raise ValueError("Incorrect project ID.")

    review = json.loads(json.dumps(data))

    # Prepare subtask estimates.
    for item in review.get("subtask_estimates", []):

        current_estimate = item.get("estimated_effort_hours")

        if current_estimate is None or current_estimate <= 0:
            raise ValueError(
                f"Invalid estimate: "
                f"{item.get('requirement_id')}:{item.get('task_id')}"
            )

        previous_approval = item.get("approved_estimate_hours")

        item["source_approved_estimate_hours"] = (
            previous_approval
            if previous_approval is not None
            else None
        )

        item["original_ml_estimate_hours"] = (
            item.get("original_ml_estimate_hours")
            if item.get("original_ml_estimate_hours") is not None
            else current_estimate
        )

        item["pm_adjusted_estimate_hours"] = current_estimate

        # Project-level approval is still pending.
        item["approved_estimate_hours"] = None

    # Prepare parent task estimates.
    for item in review.get("parent_task_estimates", []):

        current_estimate = item.get("estimated_effort_hours")

        if current_estimate is None or current_estimate <= 0:
            raise ValueError(
                f"Invalid parent estimate: "
                f"{item.get('requirement_id')}:{item.get('task_id')}"
            )

        previous_approval = item.get("approved_estimate_hours")

        item["source_approved_estimate_hours"] = (
            previous_approval
            if previous_approval is not None
            else None
        )

        item["original_ml_estimate_hours"] = (
            item.get("original_ml_estimate_hours")
            if item.get("original_ml_estimate_hours") is not None
            else current_estimate
        )

        item["pm_adjusted_estimate_hours"] = current_estimate

        item["approved_estimate_hours"] = None

    # Calculate starting project-level PM review total.
    subtask_total = round(
        sum(
            item["pm_adjusted_estimate_hours"]
            for item in review["subtask_estimates"]
        ),
        2
    )

    parent_total = round(
        sum(
            item["pm_adjusted_estimate_hours"]
            for item in review["parent_task_estimates"]
        ),
        2
    )

    if abs(subtask_total - parent_total) > 0.01:
        raise ValueError(
            f"Parent/subtask total mismatch: "
            f"{parent_total} != {subtask_total}"
        )

    review["summary"]["total_original_ml_effort_hours"] = round(
        sum(
            item["original_ml_estimate_hours"]
            for item in review["subtask_estimates"]
        ),
        2
    )

    review["summary"]["total_pm_adjusted_effort_hours"] = subtask_total

    review["summary"]["total_estimated_effort_hours"] = subtask_total

    review["approval_details"] = {
        "status": "PENDING_PM_REVIEW",
        "approved_by": None,
        "approved_at": None,
        "review_created_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "approval_level": "PROJECT"
    }

    review["review_instructions"] = {
        "editable_field": "pm_adjusted_estimate_hours",
        "approval_field": "approved_estimate_hours",
        "rule": (
            "The Project Manager may edit PM-adjusted estimates. "
            "Approved estimates will be populated only after "
            "project-level approval."
        )
    }

    write_json(REVIEW_FILE, review)

    print("\nPROJECT-LEVEL PM REVIEW CREATED")
    print("=" * 55)
    print("Project:", review["project_id"])
    print("Requirements:", review["summary"]["requirement_count"])
    print("Parent tasks:", review["summary"]["parent_task_count"])
    print("Subtasks:", review["summary"]["subtask_count"])
    print("Dependencies:", review["summary"]["dependency_count"])
    print("Starting PM-adjusted total:", subtask_total)
    print("Approval status: PENDING_PM_REVIEW")
    print("\nSaved:", REVIEW_FILE)


def approve_project_duration(pm_name):

    APPROVED_FILE = (
        PROJECT_DIR / "project_approved_duration.json"
    )

    if not isinstance(pm_name, str) or not pm_name.strip():
        raise ValueError("A valid Project Manager name is required.")

    if not REVIEW_FILE.exists():
        raise FileNotFoundError("Project PM review not found.")

    if APPROVED_FILE.exists():
        raise FileExistsError(
            f"Project duration already approved: {APPROVED_FILE}"
        )

    review = read_json(REVIEW_FILE)

    if review.get("project_id") != "PROJECT-001":
        raise ValueError("Incorrect project ID.")

    if review.get("approval_details", {}).get("status") != "PENDING_PM_REVIEW":
        raise ValueError("Project duration is not pending PM review.")

    subtasks = review.get("subtask_estimates", [])
    parents = review.get("parent_task_estimates", [])

    summary = review.get("summary", {})

    if len(subtasks) != summary.get("subtask_count"):
        raise ValueError("Subtask count does not match project summary.")

    if len(parents) != summary.get("parent_task_count"):
        raise ValueError("Parent count does not match project summary.")

    # Validate unique parent identities.
    parent_map = {}

    for parent in parents:

        req_id = parent.get("requirement_id")
        task_id = parent.get("task_id")

        if not req_id or not task_id:
            raise ValueError("Parent task identity is incomplete.")

        key = (req_id, task_id)

        if key in parent_map:
            raise ValueError(f"Duplicate parent identity: {key}")

        parent_map[key] = parent

    # Validate unique subtask identities and relationships.
    subtask_keys = set()
    subtask_totals = {}

    for item in subtasks:

        req_id = item.get("requirement_id")
        task_id = item.get("task_id")
        parent_id = item.get("parent_task_id")
        estimate = item.get("pm_adjusted_estimate_hours")

        if not req_id or not task_id or not parent_id:
            raise ValueError("Subtask identity is incomplete.")

        key = (req_id, task_id)
        parent_key = (req_id, parent_id)

        if key in subtask_keys:
            raise ValueError(f"Duplicate subtask identity: {key}")

        subtask_keys.add(key)

        if parent_key not in parent_map:
            raise ValueError(
                f"Subtask references a missing parent: {key}"
            )

        if (
            isinstance(estimate, bool)
            or not isinstance(estimate, (int, float))
            or not math.isfinite(estimate)
            or estimate <= 0
        ):
            raise ValueError(f"Invalid PM estimate: {key}")

        subtask_totals[parent_key] = (
            subtask_totals.get(parent_key, 0) + estimate
        )

    # Ensure every parent has subtasks and recalculate totals.
    for parent_key, parent in parent_map.items():

        if parent_key not in subtask_totals:
            raise ValueError(
                f"Parent has no subtasks: {parent_key}"
            )

        total = round(subtask_totals[parent_key], 2)

        parent["pm_adjusted_estimate_hours"] = total

    # Validate project totals.
    subtask_total = round(
        sum(
            item["pm_adjusted_estimate_hours"]
            for item in subtasks
        ),
        2
    )

    parent_total = round(
        sum(
            parent["pm_adjusted_estimate_hours"]
            for parent in parents
        ),
        2
    )

    if abs(subtask_total - parent_total) > 0.01:
        raise ValueError("Parent/subtask totals do not match.")

    # Populate approved values.
    for item in subtasks:
        item["approved_estimate_hours"] = (
            item["pm_adjusted_estimate_hours"]
        )
        item["estimated_effort_hours"] = (
            item["approved_estimate_hours"]
        )

    for parent in parents:
        parent["approved_estimate_hours"] = (
            parent["pm_adjusted_estimate_hours"]
        )
        parent["estimated_effort_hours"] = (
            parent["approved_estimate_hours"]
        )

    # Update project summary.
    review["summary"]["total_pm_adjusted_effort_hours"] = subtask_total
    review["summary"]["total_estimated_effort_hours"] = subtask_total

    # Record project approval.
    review["approval_details"] = {
        "status": "APPROVED",
        "approved_by": pm_name.strip(),
        "approved_at": datetime.now(timezone.utc).isoformat(),
        "approval_level": "PROJECT",
        "revision_number": 1
    }

    write_json(APPROVED_FILE, review)

    print("\nPROJECT DURATION APPROVED")
    print("=" * 55)
    print("Project:", review["project_id"])
    print("Approved by:", pm_name.strip())
    print("Approved subtasks:", len(subtasks))
    print("Approved parent tasks:", len(parents))
    print("Approved project effort:", subtask_total)
    print("Status: APPROVED")
    print("Saved:", APPROVED_FILE)


if __name__ == "__main__":

    import argparse

    parser = argparse.ArgumentParser(
        description="Project-level duration PM approval workflow"
    )

    parser.add_argument(
        "action",
        choices=["prepare", "approve"],
        help="prepare a PM review or approve project duration"
    )

    parser.add_argument(
        "--pm",
        default=None,
        help="Name of the approving Project Manager"
    )

    args = parser.parse_args()

    if args.action == "prepare":
        try:
            prepare_project_duration_review()
        except (ValueError, FileNotFoundError, FileExistsError) as error:
            parser.error(str(error))

    elif args.action == "approve":

        if not args.pm:
            parser.error("--pm is required for approval.")

        try:
            approve_project_duration(args.pm)
        except (ValueError, FileNotFoundError, FileExistsError) as error:
            parser.error(str(error))


