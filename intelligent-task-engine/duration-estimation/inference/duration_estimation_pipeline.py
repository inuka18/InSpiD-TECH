
import json
import joblib
import pandas as pd
import re
import sys

from pathlib import Path
from collections import Counter

ENGINE_ROOT = Path(__file__).resolve().parents[2]
if str(ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(ENGINE_ROOT))

from pm_approval_workflow import (
    get_approved_data,
    save_for_pm_review
)

from nlp.requirements_to_tasks_pipeline_v18 import (
    run_requirements_to_tasks_pipeline
)


# ---------------------------------------------------------
# PATHS AND MODEL CONFIGURATION
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_PATH = BASE_DIR / "duration-estimation" / "models" / "final_duration_estimation_model.pkl"
METADATA_PATH = BASE_DIR / "duration-estimation" / "models" / "duration_model_metadata.json"
OUTPUT_DIR = BASE_DIR / "output"

# These are provisional starting values.
# Replace them with actual task/project/resource information
# when those inputs become available.

DEFAULT_FEATURES = {
    "complexity": "medium",
    "story_points": 5,
    "experience_level": "mid",
    "skill_match": 0.75,
    "requirement_changes": 0,
    "uncertainty_level": "medium",
    "codebase_familiarity": 0.65,
}

ALLOWED_CATEGORIES = {
    "task_type": {
        "bug_fixing",
        "deployment",
        "development",
        "documentation",
        "integration",
        "requirement_analysis",
        "testing",
        "ui_ux_design",
    },
    "complexity": {"low", "medium", "high"},
    "experience_level": {"junior", "mid", "senior"},
    "uncertainty_level": {"low", "medium", "high"},
}

NUMERIC_RANGES = {
    "story_points": (1, 13),
    "dependency_count": (0, 6),
    "skill_match": (0.5, 1.0),
    "requirement_changes": (0, 1),
    "acceptance_criteria_count": (0, 8),
    "codebase_familiarity": (0.3, 1.0),
}


# ---------------------------------------------------------
# GENERAL HELPERS
# ---------------------------------------------------------

def get_item_id(item):
    for key in ("task_id", "subtask_id", "id"):
        value = item.get(key)

        if value is not None:
            return str(value)

    return None


def get_task_text(task):
    fields = [
        "task_name",
        "subtask_name",
        "description",
        "source_action",
        "subtask_type",
        "task_type",
        "required_roles",
    ]

    values = []

    for field in fields:
        value = task.get(field)

        if value is not None:
            values.append(str(value))

    return " ".join(values).lower()


# ---------------------------------------------------------
# TASK TYPE MAPPING
# ---------------------------------------------------------

def infer_task_type(task):
    """
    Map V18-generated task information to one of the
    eight task categories used during model training.
    """

    text = get_task_text(task)

    if any(word in text for word in [
        "test", "testing", "verify", "validation",
        "validate", "quality assurance", "qa"
    ]):
        return "testing"

    if any(word in text for word in [
        "deploy", "deployment", "release", "production"
    ]):
        return "deployment"

    if any(word in text for word in [
        "document", "documentation", "write guide",
        "technical specification"
    ]):
        return "documentation"

    if any(word in text for word in [
        "design", "wireframe", "interface", "ui",
        "ux", "layout", "prototype"
    ]):
        return "ui_ux_design"

    if any(word in text for word in [
        "integrate", "integration", "connect api",
        "third-party"
    ]):
        return "integration"

    if any(word in text for word in [
        "bug", "defect", "fix", "debug", "error correction"
    ]):
        return "bug_fixing"

    if any(word in text for word in [
        "analyse", "analyze", "analysis",
        "requirement", "acceptance criteria",
        "investigate requirement"
    ]):
        return "requirement_analysis"

    return "development"


# ---------------------------------------------------------
# ACCEPTANCE CRITERIA MAPPING
# ---------------------------------------------------------

def normalize_words(text):
    """Normalize words to improve keyword matching."""

    stop_words = {
        "the", "and", "for", "with", "from", "this",
        "that", "shall", "should", "system", "user",
        "users", "can", "allow", "implement",
        "operation", "information", "functionality",
        "an", "a", "to", "of", "in", "on", "by"
    }

    action_words = {
        "create", "register", "assign", "validate",
        "verify", "save", "store", "update", "delete",
        "retrieve", "generate", "display", "send",
        "upload", "approve", "reject", "calculate"
    }

    words = re.findall(r"[a-z]+", str(text).lower())
    normalized = set()

    for word in words:
        # Basic word normalization
        if word.endswith("ies") and len(word) > 4:
            word = word[:-3] + "y"

        elif word.endswith("ing") and len(word) > 5:
            word = word[:-3]

        elif word.endswith("ed") and len(word) > 4:
            word = word[:-2]

        elif word.endswith("s") and len(word) > 3:
            word = word[:-1]

        if word not in stop_words:
            normalized.add(word)

    return normalized, action_words


def match_acceptance_criteria(
    task,
    requirement,
    inherited_criterion_ids=None
):
    """
    Use only PM-approved acceptance criteria.

    Subtasks inherit approved criteria from their parent.
    Suggested or rejected criteria are never counted.
    """

    # Get only PM-approved criterion IDs.
    approved_ids = task.get("acceptance_criteria_ids", [])

    if not isinstance(approved_ids, list):
        approved_ids = []

    # For subtasks, inherit the parent's approved criteria.
    if inherited_criterion_ids:
        approved_ids = list(dict.fromkeys(
            approved_ids + inherited_criterion_ids
        ))

    # Return only approved criteria.
    if approved_ids:
        return {
            "criterion_ids": approved_ids,
            "count": len(approved_ids),
            "source": (
                "inherited_from_parent_task"
                if inherited_criterion_ids
                else "pm_approved_links"
            )
        }

    # No approved criteria means zero.
    return {
        "criterion_ids": [],
        "count": 0,
        "source": "no_pm_approved_criteria"
    }


# ---------------------------------------------------------
# FEATURE VALIDATION
# ---------------------------------------------------------

def validate_features(features, warnings, task_id):
    validated = dict(features)

    for field, allowed_values in ALLOWED_CATEGORIES.items():
        value = validated[field]

        if value not in allowed_values:
            raise ValueError(
                f"Invalid {field}='{value}' for task {task_id}. "
                f"Allowed values: {sorted(allowed_values)}"
            )

    for field, (minimum, maximum) in NUMERIC_RANGES.items():
        value = float(validated[field])

        if value < minimum or value > maximum:
            corrected = max(minimum, min(maximum, value))

            warnings.append(
                f"{task_id}: {field}={value} is outside the "
                f"training range [{minimum}, {maximum}]. "
                f"Clamped to {corrected}."
            )

            value = corrected

        if field in {
            "story_points",
            "dependency_count",
            "requirement_changes",
            "acceptance_criteria_count",
        }:
            value = int(round(value))

        validated[field] = value

    return validated


# ---------------------------------------------------------
# BUILD MODEL FEATURES FOR ONE TASK
# ---------------------------------------------------------

def build_task_features(
    task,
    requirement,
    dependency_counts,
    feature_defaults,
    task_feature_overrides,
    warnings,
    parent_criterion_ids=None,
):
    task_id = get_item_id(task)

    if not task_id:
        raise ValueError("A generated task has no valid ID.")

    # Begin with configurable provisional values.
    features = dict(feature_defaults)

    # Infer task category from generated task information.
    features["task_type"] = infer_task_type(task)

    # Dependency count comes from V18 dependency edges.
    features["dependency_count"] = dependency_counts.get(
        task_id, 0
    )

    # Count linked acceptance criteria where possible.
    criteria_result = match_acceptance_criteria(
        task,
        requirement,
        inherited_criterion_ids=parent_criterion_ids,
    )
    criteria_count = criteria_result["count"]
    criteria_source = criteria_result["source"]

    features["acceptance_criteria_count"] = criteria_count

    # Allow individual task-level feature overrides.
    overrides = task_feature_overrides.get(task_id, {})

    if overrides:
        features.update(overrides)

    # Keep the actual dependency count unless explicitly
    # overridden by a task-level configuration.
    if "dependency_count" not in overrides:
        features["dependency_count"] = dependency_counts.get(
            task_id, 0
        )

    if "acceptance_criteria_count" not in overrides:
        features["acceptance_criteria_count"] = criteria_count

    features = validate_features(
        features,
        warnings,
        task_id,
    )

    return features, criteria_source, criteria_result


# ---------------------------------------------------------
# MAIN INTEGRATION PIPELINE
# ---------------------------------------------------------

def run_duration_estimation_pipeline(
    requirement,
    project_config=None,
    feature_defaults=None,
    task_feature_overrides=None,
    save_output=True,
    create_pm_review=True,
    approved_tasks_data=None,
    enforce_review_state=True,
):
    """
    V18 Requirements-to-Tasks
        -> Duration Estimation ML
        -> Subtask estimates
        -> Parent task totals
    """

    project_config = project_config or {}

    feature_defaults = {
        **DEFAULT_FEATURES,
        **(feature_defaults or {}),
    }

    task_feature_overrides = task_feature_overrides or {}

    warnings = []

    # -----------------------------------------------------
    # GET REQUIREMENT ID
    # -----------------------------------------------------
    requirement_id = requirement.get("requirement_id")

    if not requirement_id:
        raise ValueError(
            "Requirement must contain a valid requirement_id."
        )

    # -----------------------------------------------------
    # PREVENT DUPLICATE DURATION ESTIMATION
    # -----------------------------------------------------
    if enforce_review_state:
        from pm_approval_workflow import load_state

        state = load_state(requirement_id)
        duration_status = (
            state.get("phases", {})
            .get("duration", {})
            .get("status", "NOT_STARTED")
        )

        if duration_status in {"PENDING_PM_REVIEW", "APPROVED"}:
            raise ValueError(
                f"Cannot run duration estimation. "
                f"Current duration phase status: {duration_status}. "
                f"Create a new revision through the PM revision workflow."
            )

    # -----------------------------------------------------
    # STAGE 1: LOAD TRAINED MODEL AND METADATA
    # -----------------------------------------------------

    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Duration model not found: {MODEL_PATH}"
        )

    if not METADATA_PATH.exists():
        raise FileNotFoundError(
            f"Model metadata not found: {METADATA_PATH}"
        )

    model = joblib.load(MODEL_PATH)

    with open(METADATA_PATH, "r", encoding="utf-8") as file:
        metadata = json.load(file)

    model_features = metadata["features"]

    # ============================================================
    # STAGE 2: LOAD PM-APPROVED TASKS
    # ============================================================

    # Do not generate tasks again.
    # Use the tasks already approved by the Project Manager.
    if approved_tasks_data is None:
        approved_tasks_data = get_approved_data(requirement_id, "tasks")

    # Read approved parent tasks and subtasks.
    parent_tasks = approved_tasks_data.get("parent_tasks", [])
    approved_subtasks = approved_tasks_data.get("subtasks", [])

    # Group the flat subtasks under their parent tasks.
    parent_to_subtasks = {
        get_item_id(parent): []
        for parent in parent_tasks
    }

    for subtask in approved_subtasks:
        parent_id = subtask.get("parent_task_id")

        if parent_id in parent_to_subtasks:
            parent_to_subtasks[parent_id].append(subtask)

    # Rebuild the nested structure expected by the existing
    # duration estimation logic.
    generated_tasks = []

    for parent in parent_tasks:
        parent_copy = dict(parent)
        parent_id = get_item_id(parent)

        parent_copy["subtasks"] = parent_to_subtasks.get(
            parent_id, []
        )

        generated_tasks.append(parent_copy)

    # Prepare executable tasks.
    # If a parent has no subtasks, estimate the parent directly.
    executable_tasks = []

    for parent in generated_tasks:
        subtasks = parent.get("subtasks", [])

        if subtasks:
            executable_tasks.extend(subtasks)
        else:
            executable_tasks.append(parent)

    # Use the dependencies approved by the PM.
    dependency_edges = approved_tasks_data.get(
        "dependencies",
        []
    )

    if not dependency_edges:
        dependency_edges = approved_tasks_data.get(
            "within_parent_dependencies",
            []
        )

    print("\nPM-approved tasks loaded successfully.")
    print(f"Parent tasks: {len(parent_tasks)}")
    print(f"Approved subtasks: {len(approved_subtasks)}")
    print(f"Executable tasks for estimation: {len(executable_tasks)}")
    print(f"Approved dependency edges: {len(dependency_edges)}")

    # -----------------------------------------------------
    # STAGE 4: COUNT APPROVED DEPENDENCIES
    # -----------------------------------------------------

    dependency_counts = Counter()

    for edge in dependency_edges:
        successor = edge.get("successor")

        if successor is not None:
            dependency_counts[str(successor)] += 1

    # -----------------------------------------------------
    # STAGE 5: PREPARE ML FEATURES
    # -----------------------------------------------------

    feature_rows = []
    task_information = []
    parent_criteria_map = {}

    for parent_task in generated_tasks:
        parent_id = parent_task.get("task_id")
        parent_result = match_acceptance_criteria(
            parent_task,
            requirement
        )
        parent_criteria_map[parent_id] = (
            parent_result["criterion_ids"]
        )
        print(
            f"Parent: {parent_id} | "
            f"Criteria: {parent_result['criterion_ids']}"
        )

    for task in executable_tasks:
        task_id = get_item_id(task)
        parent_id = task.get("parent_task_id")
        parent_criterion_ids = parent_criteria_map.get(
            parent_id,
            []
        )

        features, criteria_source, criteria_result = build_task_features(
            task=task,
            requirement=requirement,
            dependency_counts=dependency_counts,
            feature_defaults=feature_defaults,
            task_feature_overrides=task_feature_overrides,
            warnings=warnings,
            parent_criterion_ids=parent_criterion_ids,
        )

        # Use exactly the feature names and order from
        # the model's metadata.
        feature_row = {
            feature: features[feature]
            for feature in model_features
        }

        feature_rows.append(feature_row)

        task_information.append({
            "task_id": task_id,
            "parent_task_id": task.get("parent_task_id"),
            "task_name": task.get(
                "task_name",
                task.get("subtask_name", "Unnamed task")
            ),
            "item_type": (
                "subtask"
                if task.get("parent_task_id")
                else "standalone_task"
            ),
            "required_roles": task.get("required_roles", []),
            "recommended_roles": task.get("recommended_roles", []),
            "required_skills": task.get("required_skills", []),
            "role_skills": task.get("role_skills", []),
            "features": feature_row,
            "acceptance_criteria": {
                "criterion_ids": criteria_result["criterion_ids"],
                "source": criteria_source,
            },
        })

    # -----------------------------------------------------
    # STAGE 6: PREDICT DURATION
    # -----------------------------------------------------

    input_dataframe = pd.DataFrame(
        feature_rows,
        columns=model_features,
    )

    predictions = model.predict(input_dataframe)

    subtask_estimates = []

    for information, prediction in zip(
        task_information,
        predictions,
    ):
        predicted_hours = max(0.0, float(prediction))

        subtask_estimates.append({
            "requirement_id": requirement_id,
            **information,
            "estimated_effort_hours": round(
                predicted_hours, 2
            ),
            "target_unit": "person-hours",
        })

    # -----------------------------------------------------
    # STAGE 7: AGGREGATE PARENT TASK ESTIMATES
    # -----------------------------------------------------

    estimates_by_id = {
        item["task_id"]: item
        for item in subtask_estimates
    }

    parent_estimates = []

    for parent in parent_tasks:
        parent_id = get_item_id(parent)

        child_tasks = parent_to_subtasks.get(parent_id, [])

        child_estimates = [
            estimates_by_id[get_item_id(child)]
            for child in child_tasks
            if get_item_id(child) in estimates_by_id
        ]

        if not child_estimates and parent_id in estimates_by_id:
            child_estimates = [estimates_by_id[parent_id]]

        total_hours = sum(
            item["estimated_effort_hours"]
            for item in child_estimates
        )

        parent_estimates.append({
            "requirement_id": requirement_id,
            "task_id": parent_id,
            "task_name": parent.get(
                "task_name",
                parent.get("name", "Unnamed parent task")
            ),
            "estimated_effort_hours": round(
                total_hours, 2
            ),
            "target_unit": "person-hours",
            "subtask_count": len(child_estimates),
            "subtask_ids": [
                item["task_id"]
                for item in child_estimates
            ],
            "estimation_method": (
                "sum_of_subtask_estimates"
                if child_estimates
                else "direct_executable_task_estimate"
            ),
        })

    # -----------------------------------------------------
    # STAGE 8: BUILD FINAL RESULT
    # -----------------------------------------------------

    total_effort = sum(
        item["estimated_effort_hours"]
        for item in subtask_estimates
    )


    result = {
        "success": True,
        "pipeline_version": "V18_WITH_DURATION_ML",
        "requirement_id": requirement.get("requirement_id"),
        "requirement_description": requirement.get("description"),

        "duration_model": {
            "model_name": metadata.get("model_name"),
            "target": metadata.get("target"),
            "target_unit": metadata.get("target_unit"),
            "dataset_size": metadata.get("dataset_size"),
            "training_data_type": metadata.get("data_type"),
            "cross_validation": metadata.get("cross_validation"),
            "features": model_features,
        },

        "summary": {
            "parent_task_count": len(parent_estimates),
            "executable_task_count": len(subtask_estimates),
            "dependency_count": len(dependency_edges),
            "total_estimated_effort_hours": round(
                total_effort, 2
            ),
            "target_unit": "person-hours",
        },

        "parent_task_estimates": parent_estimates,
        "subtask_estimates": subtask_estimates,

        "dependencies": dependency_edges,

        "assumptions": {
            "default_features": feature_defaults,
            "provisional_defaults_used": True,
            "training_data_type": metadata.get("data_type"),
            "warnings": warnings,
        },

    }

    # -----------------------------------------------------
    # STAGE 9: SAVE JSON OUTPUT
    # -----------------------------------------------------

    if save_output:
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

        requirement_id = (
            requirement.get("requirement_id") or "unknown"
        )

        safe_requirement_id = "".join(
            char if char.isalnum() or char in "-_"
            else "_"
            for char in str(requirement_id)
        )

        output_path = (
            OUTPUT_DIR
            / f"{safe_requirement_id}_duration_estimates.json"
        )

        with open(
            output_path,
            "w",
            encoding="utf-8"
        ) as file:
            json.dump(
                result,
                file,
                indent=4,
                ensure_ascii=False,
                default=str,
            )

        result["output_file"] = str(output_path)

    # -----------------------------------------------------
    # STAGE 10: SAVE DURATION RESULTS FOR PM REVIEW
    # -----------------------------------------------------
    if create_pm_review:
        save_for_pm_review(
            requirement_id,
            "duration",
            result
        )
        print("\nDuration estimates saved for PM review.")
    else:
        print("\nIndividual PM review creation skipped.")

    return result


# ---------------------------------------------------------
# SAMPLE EXECUTION
# ---------------------------------------------------------

if __name__ == "__main__":

    requirement = {
        "requirement_id": "REQ-101",
        "description": (
            "The system shall allow administrators to create "
            "employee accounts and assign user roles."
        ),
        "acceptance_criteria": [
            {
                "criterion_id": "AC-001",
                "description": (
                    "An administrator can create an employee account."
                ),
            },
            {
                "criterion_id": "AC-002",
                "description": (
                    "An administrator can assign a role to an employee account."
                ),
            },
        ],
    }

    # These values can later come from project configuration
    # and Resource Assignment ML.
    project_config = {
        "domain_id": "generic",
    }

    result = run_duration_estimation_pipeline(
        requirement=requirement,
        project_config=project_config,
    )

    print("\n" + "=" * 65)
    print("V18 + DURATION ESTIMATION ML RESULTS")
    print("=" * 65)

    if not result["success"]:
        print("Pipeline failed:", result["reason"])

    else:
        print("\nRequirement:", result["requirement_id"])

        print("\nSUMMARY")
        print(json.dumps(result["summary"], indent=4))

        print("\nPARENT TASK ESTIMATES")

        for task in result["parent_task_estimates"]:
            print(
                task["task_id"],
                "|",
                task["task_name"],
                "|",
                task["estimated_effort_hours"],
                "person-hours",
            )

        print("\nSUBTASK ESTIMATES")

        for task in result["subtask_estimates"]:
            print(
                task["task_id"],
                "|",
                task["task_name"],
                "|",
                task["estimated_effort_hours"],
                "person-hours",
            )

        print("\nWARNINGS")

        for warning in result["assumptions"]["warnings"]:
            print("-", warning)

        print("\nSaved output:", result.get("output_file"))


