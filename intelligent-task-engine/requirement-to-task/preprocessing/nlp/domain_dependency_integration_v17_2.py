
from nlp.dependency_intelligence_v14 import (
    analyze_v14_dependencies,
    get_item_id,
    get_action,
)

from nlp.domain_dependency_engine_v17_2 import (
    infer_domain_dependencies,
)

from nlp.parallel_execution_v15 import (
    analyze_parallel_execution_v15,
)


def normalize_tasks_for_v17_2(work_items):
    """
    Adapt V14 work items to the V17.2 input format.

    Preserve the original fields and add a stable task_id.
    """
    normalized = []

    for item in work_items:
        task = dict(item)

        task_id = get_item_id(task)

        if not task_id:
            raise ValueError(
                "A work item has no supported task ID."
            )

        task["task_id"] = task_id

        # Use an existing canonical action when available.
        # Otherwise use V14's action extraction as a fallback.
        if not (
            task.get("canonical_action")
            or task.get("source_action")
            or task.get("original_action")
            or task.get("action")
        ):
            extracted_action = get_action(task)

            if extracted_action:
                task["source_action"] = extracted_action

        normalized.append(task)

    return normalized


def analyze_domain_dependency_pipeline(
    parent_tasks,
    existing_subtasks,
    recommended_subtasks,
    domain_id="generic",
    existing_dependencies=None,
    min_confidence=0.80,
    resource_capacity=None,
):
    """
    Combined V14 + V17.2 + V15 pipeline.

    Stage 1: V14 dependency intelligence.
    Stage 2: V17.2 domain-aware dependency inference.
    Stage 3: V15 parallel execution analysis.

    Returns all three stage results.
    """

    # -----------------------------------------------------
    # STAGE 1: V14
    # -----------------------------------------------------

    v14_result = analyze_v14_dependencies(
        parent_tasks=parent_tasks,
        existing_subtasks=existing_subtasks,
        recommended_subtasks=recommended_subtasks,
        existing_dependencies=existing_dependencies,
        min_confidence=min_confidence,
    )

    if not v14_result["success"]:
        return {
            "success": False,
            "stopped_at": "V14",
            "v14": v14_result,
            "v17_2": None,
            "v15": None,
            "reason": (
                "V14 dependency validation failed. "
                "Resolve existing graph problems before continuing."
            ),
        }

    # -----------------------------------------------------
    # STAGE 2: V17.2
    # -----------------------------------------------------

    v17_tasks = normalize_tasks_for_v17_2(
        v14_result["work_items"]
    )

    v17_result = infer_domain_dependencies(
        tasks=v17_tasks,
        domain_id=domain_id,
        existing_dependencies=v14_result["all_dependencies"],
        min_confidence=min_confidence,
    )

    if not v17_result["validation"]["valid"]:
        return {
            "success": False,
            "stopped_at": "V17.2",
            "v14": v14_result,
            "v17_2": v17_result,
            "v15": None,
            "reason": (
                "V17.2 dependency graph validation failed."
            ),
        }

    # -----------------------------------------------------
    # STAGE 3: V15
    # -----------------------------------------------------

    v15_result = analyze_parallel_execution_v15(
        work_items=v14_result["work_items"],
        dependencies=v17_result["dependencies"],
        resource_capacity=resource_capacity,
    )

    # -----------------------------------------------------
    # COMBINED RESULT
    # -----------------------------------------------------

    return {
        "success": (
            v14_result["success"]
            and v17_result["validation"]["valid"]
            and v15_result["success"]
        ),

        "domain_id": domain_id,

        "v14": v14_result,

        "v17_2": v17_result,

        "v15": v15_result,

        "final_dependencies": v17_result["dependencies"],

        "human_review_candidates": (
            v17_result["review_candidates"]
        ),

        "execution_levels": (
            v15_result["execution_levels"]
        ),

        "ready_tasks": v15_result["ready_tasks"],

        "blocked_tasks": v15_result["blocked_tasks"],

        "parallel_groups": (
            v15_result["resource_feasible_parallel_groups"]
        ),

        "summary": {
            "domain": domain_id,
            "work_item_count": len(v14_result["work_items"]),
            "final_dependency_count": len(
                v17_result["dependencies"]
            ),
            "domain_dependencies_added": (
                v17_result["summary"]["new_domain_dependencies"]
            ),
            "human_review_count": len(
                v17_result["review_candidates"]
            ),
            "execution_level_count": len(
                v15_result["execution_levels"]
            ),
            "resource_evaluation": (
                v15_result["resource_evaluation"]
            ),
            "valid_dependency_graph": (
                v17_result["validation"]["valid"]
            ),
        },
    }
