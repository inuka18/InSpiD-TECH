
"""
Integrated Requirements-to-Tasks Pipeline
Connects:
    Dynamic Task Generator
    V14 Dependency Intelligence
    V17.2 Domain-Aware Dependency Intelligence
    V15 Parallel Execution Intelligence
    V16 Existing Task Quality Evaluation
    V18 Domain-Aware Task Quality and Acceptance Criteria Intelligence

Existing modules are not modified.
"""

from copy import deepcopy
from typing import Any, Dict, List, Optional, Tuple

from nlp.dynamic_task_generator import generate_dynamic_tasks
from nlp.domain_dependency_integration_v17_2 import (
    analyze_domain_dependency_pipeline,
)
from nlp.domain_quality_engine_v18 import (
    analyze_domain_task_quality_v18,
)


def _get_first(data: Dict, keys: List[str], default=None):
    """Return the first present, non-empty value."""
    if not isinstance(data, dict):
        return default

    for key in keys:
        value = data.get(key)
        if value is not None and value != "":
            return value

    return default


def _get_item_id(item: Dict) -> Optional[str]:
    return _get_first(
        item,
        ["task_id", "subtask_id", "suggested_subtask_id", "id"],
    )


def _get_criterion_id(criterion: Dict) -> Optional[str]:
    return _get_first(
        criterion,
        ["criterion_id", "acceptance_criteria_id", "id", "criterionId"],
    )


def _normalise_criterion_ids(values, known_criterion_ids):
    """
    Extract only explicit criterion IDs.

    Does not use text similarity to create confirmed links.
    """
    if values is None:
        return []

    if isinstance(values, (str, int)):
        values = [values]

    if not isinstance(values, list):
        return []

    found = []

    for value in values:
        if isinstance(value, dict):
            value = _get_criterion_id(value)

        if value is None:
            continue

        value = str(value).strip()

        if value in known_criterion_ids and value not in found:
            found.append(value)

    return found


def _attach_explicit_criterion_links(task, known_criterion_ids):
    """
    Prepare explicit acceptance-criteria links for V18.

    NLP suggestions remain separate from PM-confirmed links.
    Only PM-confirmed links are used for coverage evaluation.
    """
    result = deepcopy(task)

    # Keep NLP suggestions separate for PM review.
    suggested_links = _normalise_criterion_ids(
        result.get("suggested_acceptance_criteria_ids", []),
        known_criterion_ids,
    )

    if suggested_links:
        result["suggested_acceptance_criteria_ids"] = suggested_links

    # Read links explicitly confirmed by the PM.
    confirmed_links = _normalise_criterion_ids(
        result.get("acceptance_criteria_ids", []),
        known_criterion_ids,
    )

    # Do not treat NLP suggestions as confirmed links.
    if confirmed_links:
        result["acceptance_criteria_ids"] = confirmed_links
    else:
        result["acceptance_criteria_ids"] = []

    return result

def _normalise_parent_task(task, known_criterion_ids):
    """Prepare a parent task for V18 without changing its original ID."""
    result = _attach_explicit_criterion_links(
        task,
        known_criterion_ids,
    )

    result["task_id"] = _get_item_id(task)
    result["task_name"] = _get_first(
        task,
        ["task_name", "name", "title"],
        "Unnamed parent task",
    )

    result["description"] = _get_first(
        task,
        ["description", "task_description"],
        "",
    )

    result["item_type"] = "parent_task"

    return result


def _normalise_subtask(subtask, parent_task_id, known_criterion_ids):
    """Convert a nested generated subtask into V18's task format."""
    result = _attach_explicit_criterion_links(
        subtask,
        known_criterion_ids,
    )

    result["task_id"] = _get_item_id(subtask)
    result["task_name"] = _get_first(
        subtask,
        ["subtask_name", "task_name", "name", "title"],
        "Unnamed subtask",
    )

    result["description"] = _get_first(
        subtask,
        ["description", "task_description"],
        "",
    )

    result["parent_task_id"] = parent_task_id
    result["item_type"] = "subtask"

    return result


def _flatten_generated_tasks(generated_tasks, known_criterion_ids):
    """
    Split nested generated tasks into:
        parent_tasks
        existing_subtasks
        v18_tasks

    Original task and subtask IDs are preserved.
    """
    parent_tasks = []
    existing_subtasks = []
    v18_tasks = []

    for original_parent in generated_tasks:
        parent = deepcopy(original_parent)

        nested_subtasks = parent.pop("subtasks", []) or []

        parent_id = _get_item_id(parent)

        if not parent_id:
            continue

        parent_for_dependency = deepcopy(parent)
        parent_for_dependency["task_id"] = parent_id
        parent_for_dependency["task_name"] = _get_first(
            parent,
            ["task_name", "name", "title"],
            "Unnamed parent task",
        )

        parent_tasks.append(parent_for_dependency)

        v18_tasks.append(
            _normalise_parent_task(
                parent,
                known_criterion_ids,
            )
        )

        for original_subtask in nested_subtasks:
            child = deepcopy(original_subtask)

            child_id = _get_item_id(child)

            if not child_id:
                continue

            # Keep the original subtask ID field for V14.
            child["parent_task_id"] = parent_id

            existing_subtasks.append(child)

            v18_tasks.append(
                _normalise_subtask(
                    child,
                    parent_id,
                    known_criterion_ids,
                )
            )

    return parent_tasks, existing_subtasks, v18_tasks


def _extract_recommended_subtasks(generator_result):
    """Collect V12/V13 recommendations without duplicating IDs."""
    recommendations = []
    seen_ids = set()

    result_fields = [
        "acceptance_criteria_decomposition",
        "acceptance_criteria_coverage_analysis",
    ]

    for field in result_fields:
        section = generator_result.get(field, {})

        if not isinstance(section, dict):
            continue

        items = section.get("recommended_subtasks", [])

        if not isinstance(items, list):
            continue

        for item in items:
            if not isinstance(item, dict):
                continue

            item_copy = deepcopy(item)
            item_id = _get_item_id(item_copy)

            if item_id and item_id in seen_ids:
                continue

            if item_id:
                seen_ids.add(item_id)

            recommendations.append(item_copy)

    return recommendations


def _extract_existing_dependencies(existing_subtasks):
    """
    Convert generated subtask depends_on fields into V14/V15 edges.

    Expected generated structure:
        {
            "subtask_id": "...-S02",
            "depends_on": ["...-S01"]
        }
    """
    dependencies = []
    seen_edges = set()

    for subtask in existing_subtasks:
        successor = _get_item_id(subtask)

        predecessors = subtask.get("depends_on", [])

        if isinstance(predecessors, (str, int)):
            predecessors = [predecessors]

        if not isinstance(predecessors, list):
            continue

        for predecessor in predecessors:
            if isinstance(predecessor, dict):
                predecessor = _get_first(
                    predecessor,
                    ["predecessor", "task_id", "subtask_id"],
                )

            if predecessor is None or not successor:
                continue

            predecessor = str(predecessor).strip()

            if not predecessor:
                continue

            edge = (predecessor, successor)

            if edge in seen_edges:
                continue

            seen_edges.add(edge)

            dependencies.append({
                "predecessor": predecessor,
                "successor": successor,
                "dependency_type": "FS",
                "confidence": 1.0,
                "reason": "Preserved from generated subtask depends_on field.",
                "inference_method": "existing_generated_dependency",
                "status": "existing",
            })

    return dependencies


def _build_error_result(stage, message, partial_results=None):
    return {
        "success": False,
        "stopped_at": stage,
        "reason": message,
        "partial_results": partial_results or {},
    }


def run_requirements_to_tasks_pipeline(
    requirement: Dict,
    project_config: Optional[Dict] = None,
    domain_id: Optional[str] = None,
    min_confidence: float = 0.80,
    resource_capacity: Optional[Dict] = None,
    quality_config: Optional[Dict] = None,
) -> Dict:
    """
    Run the complete Requirements-to-Tasks pipeline.

    Args:
        requirement:
            {
                "requirement_id": "REQ-101",
                "description": "...",
                "acceptance_criteria": [...]
            }

        project_config:
            Existing generator project configuration.

        domain_id:
            Optional domain profile, e.g. "generic" or "healthcare".

        min_confidence:
            Dependency inference threshold.

        resource_capacity:
            Optional role-capacity dictionary for V15.

        quality_config:
            Optional V18 quality thresholds.

    Returns:
        Consolidated result containing generated tasks,
        dependency analysis, parallel execution, V16 and V18.
    """

    if not isinstance(requirement, dict):
        return _build_error_result(
            "INPUT_VALIDATION",
            "requirement must be a dictionary.",
        )

    if not requirement.get("description"):
        return _build_error_result(
            "INPUT_VALIDATION",
            "requirement.description is required.",
        )

    project_config = project_config or {}

    if not isinstance(project_config, dict):
        return _build_error_result(
            "INPUT_VALIDATION",
            "project_config must be a dictionary.",
        )

    acceptance_criteria = requirement.get(
        "acceptance_criteria",
        [],
    )

    if not isinstance(acceptance_criteria, list):
        return _build_error_result(
            "INPUT_VALIDATION",
            "acceptance_criteria must be a list.",
        )

    for index, criterion in enumerate(acceptance_criteria):
        if not isinstance(criterion, dict):
            return _build_error_result(
                "INPUT_VALIDATION",
                f"Acceptance criterion at index {index} must be a dictionary.",
            )

    criterion_ids = [
        _get_criterion_id(item)
        for item in acceptance_criteria
    ]

    if any(not value for value in criterion_ids):
        return _build_error_result(
            "INPUT_VALIDATION",
            "Every acceptance criterion must have a valid ID.",
        )

    if len(criterion_ids) != len(set(criterion_ids)):
        return _build_error_result(
            "INPUT_VALIDATION",
            "Duplicate acceptance criterion IDs found.",
        )

    known_criterion_ids = set(criterion_ids)

    # -----------------------------------------------------
    # STAGE 1: DYNAMIC TASK GENERATION
    # -----------------------------------------------------

    try:
        generator_result = generate_dynamic_tasks(
            requirement=requirement,
            project_config=project_config,
            domain_id=domain_id,
        )
    except Exception as exc:
        return _build_error_result(
            "TASK_GENERATION",
            str(exc),
        )

    if not isinstance(generator_result, dict):
        return _build_error_result(
            "TASK_GENERATION",
            "The task generator did not return a dictionary.",
        )

    generated_tasks = generator_result.get("generated_tasks", [])

    if not isinstance(generated_tasks, list):
        return _build_error_result(
            "TASK_GENERATION",
            "generated_tasks must be a list.",
            {"generator": generator_result},
        )

    if not generated_tasks:
        return {
            "success": False,
            "stopped_at": "TASK_GENERATION",
            "reason": "No tasks were generated. Human review is required.",
            "generator": generator_result,
            "summary": {
                "generated_parent_tasks": 0,
                "generated_subtasks": 0,
            },
        }

    # -----------------------------------------------------
    # STAGE 2: FLATTEN AND NORMALISE
    # -----------------------------------------------------

    (
        parent_tasks,
        existing_subtasks,
        v18_tasks,
    ) = _flatten_generated_tasks(
        generated_tasks,
        known_criterion_ids,
    )

    if not parent_tasks:
        return _build_error_result(
            "TASK_NORMALISATION",
            "No valid parent task IDs were found.",
            {"generator": generator_result},
        )

    recommendations = _extract_recommended_subtasks(
        generator_result
    )

    existing_dependencies = _extract_existing_dependencies(
        existing_subtasks
    )

    # -----------------------------------------------------
    # STAGE 3: V14 + V17.2 + V15
    # -----------------------------------------------------

    effective_domain_id = (
        domain_id
        or project_config.get("domain_id")
        or (
            generator_result.get("domain_configuration") or {}
        ).get("domain_id")
        or "generic"
    )

    try:
        dependency_result = analyze_domain_dependency_pipeline(
            parent_tasks=parent_tasks,
            existing_subtasks=existing_subtasks,
            recommended_subtasks=recommendations,
            domain_id=effective_domain_id,
            existing_dependencies=existing_dependencies,
            min_confidence=min_confidence,
            resource_capacity=resource_capacity,
        )
    except Exception as exc:
        return _build_error_result(
            "DEPENDENCY_ANALYSIS",
            str(exc),
            {"generator": generator_result},
        )

    if not dependency_result.get("success"):
        return {
            "success": False,
            "stopped_at": "DEPENDENCY_ANALYSIS",
            "reason": dependency_result.get(
                "reason",
                "Dependency analysis did not complete successfully.",
            ),
            "generator": generator_result,
            "dependency_analysis": dependency_result,
            "summary": {
                "generated_parent_tasks": len(parent_tasks),
                "generated_subtasks": len(existing_subtasks),
            },
        }

    # -----------------------------------------------------
    # STAGE 4: V18 TASK QUALITY AND CRITERIA COVERAGE
    # -----------------------------------------------------

    try:
        quality_result = analyze_domain_task_quality_v18(
            tasks=v18_tasks,
            acceptance_criteria=acceptance_criteria,
            domain_id=effective_domain_id,
            quality_config=quality_config,
        )
    except Exception as exc:
        return _build_error_result(
            "V18_QUALITY_ANALYSIS",
            str(exc),
            {
                "generator": generator_result,
                "dependency_analysis": dependency_result,
            },
        )

    if not quality_result.get("success"):
        return {
            "success": False,
            "stopped_at": "V18_QUALITY_ANALYSIS",
            "reason": "V18 input validation or quality analysis failed.",
            "generator": generator_result,
            "dependency_analysis": dependency_result,
            "quality_analysis": quality_result,
        }

    # -----------------------------------------------------
    # STAGE 5: CONSOLIDATED OUTPUT
    # -----------------------------------------------------

    dependency_summary = dependency_result.get("summary", {})
    quality_summary = quality_result.get("summary", {})

    return {
        "success": True,
        "pipeline_version": "V18_INTEGRATED",
        "requirement_id": generator_result.get("requirement_id"),
        "requirement_description": generator_result.get(
            "requirement_description"
        ),
        "domain_id": effective_domain_id,

        "generator": generator_result,

        "generated_tasks": generated_tasks,

        "normalised_tasks_for_quality": v18_tasks,

        "dependency_analysis": dependency_result,

        "quality_analysis": quality_result,

        "final_dependencies": dependency_result.get(
            "final_dependencies",
            [],
        ),

        "parallel_execution": {
            "execution_levels": dependency_result.get(
                "execution_levels",
                [],
            ),
            "ready_tasks": dependency_result.get(
                "ready_tasks",
                [],
            ),
            "blocked_tasks": dependency_result.get(
                "blocked_tasks",
                [],
            ),
            "parallel_groups": dependency_result.get(
                "parallel_groups",
                [],
            ),
        },

        "human_review": {
            "dependency_candidates": dependency_result.get(
                "human_review_candidates",
                [],
            ),
            "quality_review": quality_result.get(
                "human_review",
                {},
            ),
            "acceptance_criteria_coverage": quality_result.get(
                "acceptance_criteria_coverage",
                {},
            ),
        },

        "summary": {
            "generated_parent_tasks": len(parent_tasks),
            "generated_subtasks": len(existing_subtasks),
            "total_quality_evaluated_tasks": len(v18_tasks),
            "acceptance_criteria_count": len(acceptance_criteria),
            "dependency_count": len(
                dependency_result.get("final_dependencies", [])
            ),
            "dependency_review_count": len(
                dependency_result.get("human_review_candidates", [])
            ),
            "quality_average_score": quality_result.get(
                "average_quality_score"
            ),
            "dependency_analysis": dependency_summary,
            "quality_analysis": quality_summary,
            "v16_evaluation_preserved": (
                "task_quality_evaluation" in generator_result
            ),
            "v18_evaluation_completed": True,
        },

        "automation_note": (
            "This pipeline combines rule-based NLP, domain configuration, "
            "dependency heuristics and quality evaluation. Generated "
            "tasks and inferred dependencies should be reviewed by a "
            "human before being committed to a project backlog. "
            "V15 parallel groups are role-capacity estimates, not "
            "confirmed employee schedules."
        ),
    }


# Convenient alias for callers.
generate_requirements_to_tasks = run_requirements_to_tasks_pipeline
