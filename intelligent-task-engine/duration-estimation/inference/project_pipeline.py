
import json
from pathlib import Path
from datetime import datetime, timezone
import sys

ENGINE_ROOT = Path(__file__).resolve().parents[2]
INFERENCE_DIR = Path(__file__).resolve().parent
for import_root in (ENGINE_ROOT, INFERENCE_DIR):
    if str(import_root) not in sys.path:
        sys.path.insert(0, str(import_root))

from pm_approval_workflow import get_approved_data
from integrated_requirement_duration_pipeline import (
    run_duration_estimation_pipeline
)


# ---------------------------------------------------------
# PATHS
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

PROJECT_INPUT = BASE_DIR / "requirement-to-task" / "datasets" / "project_requirements.json"
PROJECT_OUTPUT_DIR = BASE_DIR / "output" / "projects" / "PROJECT-001"

PROJECT_ESTIMATES_FILE = (
    PROJECT_OUTPUT_DIR / "project_duration_estimates.json"
)

PROJECT_CONFIG_FILE = BASE_DIR / "requirement-to-task" / "schemas" / "project_config.json"

EXISTING_REQ101_DURATION = (
    BASE_DIR / "output" / "pm_reviews" / "REQ-101"
    / "02_approved_duration.json"
)


# ---------------------------------------------------------
# HELPERS
# ---------------------------------------------------------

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
            ensure_ascii=False,
            default=str
        )


def validate_unique_requirement_ids(requirements):
    ids = [item.get("requirement_id") for item in requirements]

    if None in ids:
        raise ValueError("A requirement is missing its ID.")

    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate requirement IDs found.")


def validate_unique_task_keys(items, label):
    keys = set()

    for item in items:
        requirement_id = item.get("requirement_id")
        task_id = item.get("task_id")

        if not requirement_id or not task_id:
            raise ValueError(
                f"{label} contains an estimate without "
                "requirement_id or task_id."
            )

        key = f"{requirement_id}:{task_id}"

        if key in keys:
            raise ValueError(
                f"Duplicate composite task identity: {key}"
            )

        keys.add(key)


# ---------------------------------------------------------
# MAIN PROJECT DURATION PIPELINE
# ---------------------------------------------------------

def run_project_duration_pipeline():

    print("\n" + "=" * 65)
    print("PROJECT-LEVEL DURATION ESTIMATION")
    print("=" * 65)

    # -----------------------------------------------------
    # STAGE 1: LOAD PROJECT INPUT
    # -----------------------------------------------------

    if not PROJECT_INPUT.exists():
        raise FileNotFoundError(PROJECT_INPUT)

    project_data = read_json(PROJECT_INPUT)

    project_id = project_data["project_id"]
    requirements = project_data["requirements"]

    if project_id != "PROJECT-001":
        raise ValueError(
            f"Unexpected project ID: {project_id}"
        )

    validate_unique_requirement_ids(requirements)

    project_config = read_json(PROJECT_CONFIG_FILE)

    if project_config.get("project_id") != project_id:
        raise ValueError(
            "Project ID mismatch between project requirements "
            "and project configuration."
        )

    print("\nProject:", project_id)
    print("Requirements:", len(requirements))

    # -----------------------------------------------------
    # STAGE 2: CHECK ALL TASK APPROVALS
    # -----------------------------------------------------

    approved_task_data = {}

    for requirement in requirements:

        requirement_id = requirement["requirement_id"]

        approved = get_approved_data(
            requirement_id,
            "tasks"
        )

        approved_task_data[requirement_id] = approved

        print(
            requirement_id,
            "| APPROVED",
            "| Parents:", len(approved.get("parent_tasks", [])),
            "| Subtasks:", len(approved.get("subtasks", []))
        )

    # -----------------------------------------------------
    # STAGE 3: LOAD EXISTING REQ-101 APPROVED DURATION
    # -----------------------------------------------------

    if not EXISTING_REQ101_DURATION.exists():
        raise FileNotFoundError(
            "Existing REQ-101 approved duration not found."
        )

    req101_duration = read_json(
        EXISTING_REQ101_DURATION
    )

    approval = req101_duration.get("approval_details", {})

    if approval.get("status") != "APPROVED":
        raise ValueError(
            "REQ-101 duration is not approved."
        )

    if req101_duration.get("requirement_id") != "REQ-101":
        raise ValueError(
            "REQ-101 duration file contains the wrong requirement."
        )

    req101_total = req101_duration["summary"][
        "total_estimated_effort_hours"
    ]

    if round(float(req101_total), 2) != 203.00:
        raise ValueError(
            "Unexpected REQ-101 approved total."
        )

    print("\nREQ-101 existing approved duration preserved.")
    print("Approved hours:", req101_total)

    # -----------------------------------------------------
    # STAGE 4: COLLECT PROJECT ESTIMATES
    # -----------------------------------------------------

    all_parent_estimates = []
    all_subtask_estimates = []
    all_dependencies = []

    requirement_summaries = []

    duration_model_info = None
    estimation_warnings = []

    for requirement in requirements:

        requirement_id = requirement["requirement_id"]

        print("\nProcessing:", requirement_id)

        # -------------------------------------------------
        # REQ-101: REUSE APPROVED DATA
        # -------------------------------------------------

        if requirement_id == "REQ-101":

            result = req101_duration

            print(
                "Using existing approved duration:",
                req101_total,
                "hours"
            )

        # -------------------------------------------------
        # REQ-102 TO REQ-105: GENERATE NEW ML ESTIMATES
        # -------------------------------------------------

        else:

            print("Generating ML duration estimates...")

            result = run_duration_estimation_pipeline(
                requirement=requirement,
                project_config=project_config,
                save_output=True,
                create_pm_review=False
            )

            if not result.get("success"):
                raise RuntimeError(
                    f"Duration estimation failed for {requirement_id}"
                )

        # -------------------------------------------------
        # ADD REQUIREMENT IDENTITIES
        # -------------------------------------------------

        parent_estimates = []

        for item in result.get("parent_task_estimates", []):

            estimate = dict(item)
            estimate["requirement_id"] = requirement_id

            parent_estimates.append(estimate)

        subtask_estimates = []

        for item in result.get("subtask_estimates", []):

            estimate = dict(item)
            estimate["requirement_id"] = requirement_id

            subtask_estimates.append(estimate)

        # -------------------------------------------------
        # COLLECT DEPENDENCIES
        # -------------------------------------------------

        dependencies = []

        for edge in result.get("dependencies", []):

            dependency = dict(edge)
            dependency["requirement_id"] = requirement_id

            dependencies.append(dependency)

        all_parent_estimates.extend(parent_estimates)
        all_subtask_estimates.extend(subtask_estimates)
        all_dependencies.extend(dependencies)

        # -------------------------------------------------
        # REQUIREMENT SUMMARY
        # -------------------------------------------------

        requirement_total = sum(
            float(item["estimated_effort_hours"])
            for item in subtask_estimates
        )

        requirement_summaries.append({
            "requirement_id": requirement_id,
            "parent_task_count": len(parent_estimates),
            "subtask_count": len(subtask_estimates),
            "dependency_count": len(dependencies),
            "total_estimated_effort_hours": round(
                requirement_total, 2
            ),
            "duration_source": (
                "existing_pm_approved_duration"
                if requirement_id == "REQ-101"
                else "new_ml_estimation"
            )
        })

        if duration_model_info is None:
            duration_model_info = result.get("duration_model")

        estimation_warnings.extend(
            result.get("assumptions", {}).get("warnings", [])
        )

    # -----------------------------------------------------
    # STAGE 5: VALIDATE UNIQUE TASK IDENTITIES
    # -----------------------------------------------------

    validate_unique_task_keys(
        all_parent_estimates,
        "Parent estimates"
    )

    validate_unique_task_keys(
        all_subtask_estimates,
        "Subtask estimates"
    )

    # -----------------------------------------------------
    # STAGE 6: CALCULATE PROJECT TOTAL
    # -----------------------------------------------------

    project_total = sum(
        float(item["estimated_effort_hours"])
        for item in all_subtask_estimates
    )

    parent_total = sum(
        float(item["estimated_effort_hours"])
        for item in all_parent_estimates
    )

    if round(project_total, 2) != round(parent_total, 2):
        raise ValueError(
            "Project parent and subtask totals do not match."
        )

    # -----------------------------------------------------
    # STAGE 7: BUILD CONSOLIDATED RESULT
    # -----------------------------------------------------

    project_result = {

        "success": True,

        "project_id": project_id,
        "project_name": project_data.get("project_name"),

        "pipeline_version": "PROJECT_LEVEL_DURATION_V1",

        "created_at": datetime.now(
            timezone.utc
        ).isoformat(),

        "duration_model": duration_model_info,

        "summary": {
            "requirement_count": len(requirements),
            "parent_task_count": len(all_parent_estimates),
            "subtask_count": len(all_subtask_estimates),
            "dependency_count": len(all_dependencies),
            "total_estimated_effort_hours": round(
                project_total, 2
            ),
            "target_unit": "person-hours"
        },

        "requirement_summaries": requirement_summaries,

        "parent_task_estimates": all_parent_estimates,

        "subtask_estimates": all_subtask_estimates,

        "dependencies": all_dependencies,

        "assumptions": {
            "req101_existing_approval_preserved": True,
            "individual_duration_reviews_created": False,
            "shared_project_requirement_pool": True,
            "warnings": estimation_warnings
        }
    }

    # -----------------------------------------------------
    # STAGE 8: SAVE PROJECT ESTIMATES
    # -----------------------------------------------------

    write_json(
        PROJECT_ESTIMATES_FILE,
        project_result
    )

    print("\n" + "=" * 65)
    print("PROJECT DURATION ESTIMATION COMPLETED")
    print("=" * 65)

    print("Project:", project_id)
    print("Requirements:", len(requirements))
    print("Parent tasks:", len(all_parent_estimates))
    print("Subtasks:", len(all_subtask_estimates))
    print("Dependencies:", len(all_dependencies))

    print(
        "Project estimated effort:",
        round(project_total, 2),
        "person-hours"
    )

    print("\nRequirement totals:")

    for item in requirement_summaries:

        print(
            item["requirement_id"],
            "|",
            item["total_estimated_effort_hours"],
            "hours",
            "|",
            item["duration_source"]
        )

    print("\nSaved:", PROJECT_ESTIMATES_FILE)

    return project_result


# ---------------------------------------------------------
# EXECUTION
# ---------------------------------------------------------

if __name__ == "__main__":

    run_project_duration_pipeline()
