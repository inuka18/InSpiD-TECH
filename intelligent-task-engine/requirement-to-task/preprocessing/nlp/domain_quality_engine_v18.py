
"""
V18 - Domain-Aware Task Quality and Acceptance Criteria Intelligence

Evaluates:
1. Task quality
2. Acceptance-criteria traceability
3. Missing acceptance-criteria coverage
4. Duplicate / overlapping tasks
5. Human-review requirements

This module is intentionally independent of earlier modules.
It accepts domain-specific quality configuration so that profiles
can define their own quality expectations.
"""

import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Set


DEFAULT_QUALITY_CONFIG = {
    "minimum_name_words": 3,
    "minimum_description_words": 5,
    "minimum_quality_score": 70,
    "duplicate_similarity_threshold": 0.85,
    "vague_terms": [
        "manage",
        "handle",
        "process",
        "support",
        "do",
        "etc",
        "some",
        "various",
        "appropriate",
        "user friendly",
    ],
    "required_task_fields": ["task_id", "task_name"],
}


def _text(value: Any) -> str:
    """Convert a value safely into normalized text."""
    if value is None:
        return ""
    if isinstance(value, list):
        return " ".join(_text(item) for item in value)
    if isinstance(value, dict):
        return " ".join(_text(item) for item in value.values())
    return str(value).strip()


def _get_first(item: Dict, keys: List[str], default=None):
    for key in keys:
        value = item.get(key)
        if value not in (None, "", []):
            return value
    return default


def _task_id(task: Dict) -> str:
    return _text(_get_first(task, ["task_id", "id", "taskId"]))


def _task_name(task: Dict) -> str:
    return _text(
        _get_first(task, ["task_name", "name", "title", "suggested_subtask_name"])
    )


def _task_description(task: Dict) -> str:
    return _text(
        _get_first(
            task,
            ["task_description", "description", "details", "suggested_subtask"],
        )
    )


def _task_action_group(task: Dict) -> Optional[str]:
    """
    Identify approval and rejection actions.

    Supports parent task action fields and subtask names.
    """
    action_text = " ".join([
        _text(task.get("source_action")),
        _text(task.get("original_action")),
        _text(task.get("canonical_action")),
        _task_name(task),
        _task_description(task),
    ]).lower()

    words = _words(action_text)

    approval_words = {
        "approve", "approval", "approved",
        "accept", "acceptance", "authorize", "authorized"
    }

    rejection_words = {
        "reject", "rejection", "rejected",
        "deny", "denial", "decline", "declined"
    }

    if words.intersection(approval_words):
        return "APPROVAL"

    if words.intersection(rejection_words):
        return "REJECTION"

    return None


def _criterion_id(criterion: Dict) -> str:
    return _text(
        _get_first(
            criterion,
            ["criterion_id", "acceptance_criteria_id", "id", "criterionId"],
        )
    )


def _criterion_text(criterion: Dict) -> str:
    return _text(
        _get_first(
            criterion,
            ["criterion", "description", "text", "acceptance_criterion", "name"],
        )
    )


def _linked_criterion_ids(task: Dict) -> Set[str]:
    """Read explicit criterion links only; do not infer confirmed links."""
    values = _get_first(
        task,
        [
            "acceptance_criteria_ids",
            "criterion_ids",
            "source_criteria_ids",
            "linked_criterion_ids",
        ],
        [],
    )

    if isinstance(values, str):
        values = [values]

    if not isinstance(values, list):
        return set()

    return {_text(value) for value in values if _text(value)}


def _words(value: str) -> Set[str]:
    return set(re.findall(r"[a-zA-Z0-9]+", value.lower()))


def _similarity(first: str, second: str) -> float:
    """Combine phrase similarity and word overlap."""
    first_normalized = " ".join(first.lower().split())
    second_normalized = " ".join(second.lower().split())

    if not first_normalized or not second_normalized:
        return 0.0

    sequence_score = SequenceMatcher(
        None, first_normalized, second_normalized
    ).ratio()

    first_words = _words(first_normalized)
    second_words = _words(second_normalized)
    union = first_words | second_words
    overlap_score = (
        len(first_words & second_words) / len(union) if union else 0.0
    )

    return round(max(sequence_score, overlap_score), 3)


def validate_v18_input(tasks, acceptance_criteria):
    errors = []

    if not isinstance(tasks, list):
        errors.append("tasks must be a list")
    if not isinstance(acceptance_criteria, list):
        errors.append("acceptance_criteria must be a list")

    if errors:
        return {"valid": False, "errors": errors}

    for index, task in enumerate(tasks):
        if not isinstance(task, dict):
            errors.append(f"Task at index {index} must be a dictionary")

    for index, criterion in enumerate(acceptance_criteria):
        if not isinstance(criterion, dict):
            errors.append(
                f"Acceptance criterion at index {index} must be a dictionary"
            )

    if errors:
        return {"valid": False, "errors": errors}

    task_ids = [_task_id(task) for task in tasks]
    criterion_ids = [_criterion_id(item) for item in acceptance_criteria]

    if any(not value for value in task_ids):
        errors.append("Every task must have a task ID")

    if len(task_ids) != len(set(task_ids)):
        errors.append("Duplicate task IDs found")

    if any(not value for value in criterion_ids):
        errors.append("Every acceptance criterion must have an ID")

    if len(criterion_ids) != len(set(criterion_ids)):
        errors.append("Duplicate acceptance criterion IDs found")

    return {"valid": not errors, "errors": errors}


def evaluate_task_quality(
    task: Dict,
    quality_config: Optional[Dict] = None,
) -> Dict:
    config = {**DEFAULT_QUALITY_CONFIG, **(quality_config or {})}

    name = _task_name(task)
    description = _task_description(task)
    roles = _get_first(task, ["required_roles", "recommended_roles", "roles"], [])

    if isinstance(roles, str):
        roles = [roles]

    checks = []
    score = 100

    def add_check(name, passed, deduction, message):
        nonlocal score
        checks.append({
            "check": name,
            "passed": passed,
            "message": message,
        })
        if not passed:
            score -= deduction

    required_fields = config.get("required_task_fields", ["task_id", "task_name"])
    for field in required_fields:
        value = task.get(field)
        # Support common alternative field names.
        if field == "task_id":
            value = value or _task_id(task)
        elif field == "task_name":
            value = value or name

        add_check(
            f"required_field:{field}",
            bool(value),
            20,
            f"Required field '{field}' is present"
            if value else f"Required field '{field}' is missing",
        )

    name_word_count = len(name.split())
    add_check(
        "task_name_clarity",
        name_word_count >= int(config["minimum_name_words"]),
        10,
        "Task name has sufficient detail"
        if name_word_count >= int(config["minimum_name_words"])
        else "Task name may be too short or unclear",
    )

    description_word_count = len(description.split())
    add_check(
        "description_detail",
        description_word_count >= int(config["minimum_description_words"]),
        10,
        "Task description has sufficient detail"
        if description_word_count >= int(config["minimum_description_words"])
        else "Task description is missing or too brief",
    )

    vague_terms = [
        term.lower() for term in config.get("vague_terms", [])
    ]
    combined_text = f"{name} {description}".lower()
    found_vague_terms = [
        term for term in vague_terms
        if re.search(r"\b" + re.escape(term) + r"\b", combined_text)
    ]

    add_check(
        "vague_wording",
        not found_vague_terms,
        15,
        "No configured vague terms found"
        if not found_vague_terms
        else f"Potentially vague terms: {found_vague_terms}",
    )

    add_check(
        "role_assignment",
        bool(roles),
        15,
        "At least one role is assigned"
        if roles else "No recommended or required role is assigned",
    )

    score = max(0, min(100, score))
    minimum_score = int(config["minimum_quality_score"])
    missing_role = not bool(roles)
    review_required = (
        score < minimum_score
        or bool(found_vague_terms)
        or missing_role
    )

    return {
        "task_id": _task_id(task),
        "task_name": name,
        "quality_score": score,
        "quality_status": (
            "REVIEW_REQUIRED" if review_required else "PASS"
        ),
        "checks": checks,
        "vague_terms_found": found_vague_terms,
        "review_required": review_required,
    }


def analyze_acceptance_criteria_coverage(
    tasks: List[Dict],
    acceptance_criteria: List[Dict],
) -> Dict:
    """
    Confirm coverage using explicit task-to-criterion links.

    Text similarity is reported only as a review candidate.
    It is not counted as confirmed coverage.
    """
    criterion_ids = {_criterion_id(item) for item in acceptance_criteria}
    confirmed = {criterion_id: [] for criterion_id in criterion_ids}
    invalid_links = []
    possible_matches = []

    for task in tasks:
        task_id = _task_id(task)

        for linked_id in _linked_criterion_ids(task):
            if linked_id not in criterion_ids:
                invalid_links.append({
                    "task_id": task_id,
                    "criterion_id": linked_id,
                    "reason": "Referenced acceptance criterion does not exist",
                })
            else:
                confirmed[linked_id].append(task_id)

    for criterion in acceptance_criteria:
        cid = _criterion_id(criterion)

        # Skip criteria already confirmed by the PM.
        if confirmed[cid]:
            continue

        for task in tasks:
            suggested_values = task.get(
                "suggested_acceptance_criteria_ids", []
            )

            if isinstance(suggested_values, str):
                suggested_values = [suggested_values]

            if not isinstance(suggested_values, list):
                continue

            suggested_ids = {
                _text(value)
                for value in suggested_values
                if _text(value)
            }

            if cid in suggested_ids:
                possible_matches.append({
                    "criterion_id": cid,
                    "task_id": _task_id(task),
                    "similarity": 1.0,
                    "status": "NLP_SUGGESTION_REQUIRES_PM_REVIEW",
                })

    covered = [
        cid for cid, linked_tasks in confirmed.items() if linked_tasks
    ]
    missing = [
        cid for cid, linked_tasks in confirmed.items() if not linked_tasks
    ]

    total = len(criterion_ids)
    coverage_percentage = (
        round((len(covered) / total) * 100, 2) if total else 100.0
    )

    return {
        "total_criteria": total,
        "covered_criteria": covered,
        "missing_criteria": missing,
        "confirmed_coverage_percentage": coverage_percentage,
        "confirmed_traceability": [
            {
                "criterion_id": cid,
                "task_ids": task_ids,
            }
            for cid, task_ids in confirmed.items()
        ],
        "possible_matches_for_review": possible_matches,
        "invalid_links": invalid_links,
    }


def detect_duplicate_tasks(
    tasks: List[Dict],
    similarity_threshold: Optional[float] = None,
    quality_config: Optional[Dict] = None,
) -> List[Dict]:
    config = {**DEFAULT_QUALITY_CONFIG, **(quality_config or {})}

    threshold = (
        float(similarity_threshold)
        if similarity_threshold is not None
        else float(config["duplicate_similarity_threshold"])
    )

    duplicates = []

    for index, first in enumerate(tasks):
        for second in tasks[index + 1:]:

            first_action = _task_action_group(first)
            second_action = _task_action_group(second)

            # Different business actions are not duplicates.
            if (
                first_action
                and second_action
                and first_action != second_action
            ):
                continue

            score = _similarity(
                _task_name(first),
                _task_name(second),
            )

            if score >= threshold:
                duplicates.append({
                    "first_task_id": _task_id(first),
                    "second_task_id": _task_id(second),
                    "similarity": score,
                    "status": "POTENTIAL_DUPLICATE_REQUIRES_REVIEW",
                })

    return duplicates


def analyze_domain_task_quality_v18(
    tasks: List[Dict],
    acceptance_criteria: List[Dict],
    domain_id: str = "generic",
    quality_config: Optional[Dict] = None,
) -> Dict:
    """
    Main V18 entry point.

    quality_config allows each domain to define its own thresholds,
    vague terms and required task fields.
    """
    validation = validate_v18_input(tasks, acceptance_criteria)

    if not validation["valid"]:
        return {
            "success": False,
            "domain_id": domain_id,
            "validation": validation,
            "error": "Invalid V18 input",
        }

    task_quality = [
        evaluate_task_quality(task, quality_config)
        for task in tasks
    ]

    coverage = analyze_acceptance_criteria_coverage(
        tasks, acceptance_criteria
    )

    duplicates = detect_duplicate_tasks(
        tasks,
        quality_config=quality_config,
    )

    review_task_ids = {
        result["task_id"]
        for result in task_quality
        if result["review_required"]
    }

    for duplicate in duplicates:
        review_task_ids.add(duplicate["first_task_id"])
        review_task_ids.add(duplicate["second_task_id"])

    for invalid_link in coverage["invalid_links"]:
        review_task_ids.add(invalid_link["task_id"])

    average_quality = (
        round(
            sum(item["quality_score"] for item in task_quality)
            / len(task_quality),
            2,
        )
        if task_quality else 0.0
    )

    human_review = {
        "task_ids": sorted(review_task_ids),
        "missing_criterion_ids": coverage["missing_criteria"],
        "possible_coverage_matches": coverage["possible_matches_for_review"],
        "potential_duplicates": duplicates,
        "invalid_criterion_links": coverage["invalid_links"],
    }

    return {
        "success": True,
        "version": "V18",
        "domain_id": domain_id,
        "validation": validation,
        "task_quality": task_quality,
        "average_quality_score": average_quality,
        "acceptance_criteria_coverage": coverage,
        "duplicate_tasks": duplicates,
        "human_review": human_review,
        "summary": {
            "total_tasks": len(tasks),
            "tasks_passing_quality": sum(
                1 for item in task_quality
                if item["quality_status"] == "PASS"
            ),
            "tasks_requiring_review": len(review_task_ids),
            "total_acceptance_criteria": coverage["total_criteria"],
            "confirmed_coverage_percentage": (
                coverage["confirmed_coverage_percentage"]
            ),
            "potential_duplicate_pairs": len(duplicates),
        },
    }
