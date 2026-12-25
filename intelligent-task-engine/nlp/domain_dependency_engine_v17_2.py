
from collections import defaultdict, deque

from nlp.domain_configuration_v17 import (
    load_domain_profile,
    resolve_action,
    get_dependency_rules,
)


def _get_task_id(task):
    """Read a task ID using common task field names."""
    return (
        task.get("task_id")
        or task.get("id")
        or task.get("taskId")
    )


def _get_task_action(task):
    """Prefer the domain-normalized action."""
    return (
        task.get("canonical_action")
        or task.get("source_action")
        or task.get("original_action")
        or task.get("action")
        or ""
    )


def _get_task_objects(task):
    """Extract objects/targets used for compatibility checks."""
    objects = task.get("objects", [])

    if isinstance(objects, str):
        objects = [objects]

    target = task.get("target") or task.get("object")

    if target:
        if isinstance(target, list):
            objects.extend(target)
        else:
            objects.append(target)

    return {
        str(value).strip().lower()
        for value in objects
        if value and str(value).strip()
    }


def _get_task_context(task):
    """Combine available task text for evidence matching."""
    values = [
        task.get("name", ""),
        task.get("title", ""),
        task.get("description", ""),
        task.get("context", ""),
    ]

    return " ".join(
        str(value).lower()
        for value in values
        if value
    )


def _normalise_action(action, profile):
    """Convert an action into the canonical domain action."""
    if not action:
        return ""

    result = resolve_action(action, profile)

    if isinstance(result, dict):
        return (
            result.get("canonical_action")
            or result.get("action")
            or action.lower()
        )

    if isinstance(result, str):
        return result.lower()

    return action.lower()


def _objects_compatible(first, second):
    """
    Return True when the tasks share at least one object.
    Empty object lists are treated as uncertain, not as a match.
    """
    if not first or not second:
        return None

    for a in first:
        for b in second:
            if a == b or a in b or b in a:
                return True

    return False


def _build_graph(task_ids, dependencies):
    graph = defaultdict(list)
    indegree = {task_id: 0 for task_id in task_ids}

    errors = []

    for dependency in dependencies:
        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if predecessor not in indegree:
            errors.append(
                f"Unknown predecessor: {predecessor}"
            )
            continue

        if successor not in indegree:
            errors.append(
                f"Unknown successor: {successor}"
            )
            continue

        if successor not in graph[predecessor]:
            graph[predecessor].append(successor)
            indegree[successor] += 1

    return graph, indegree, errors


def validate_dependency_dag(task_ids, dependencies):
    """
    Validate dependency references and detect circular dependencies.
    Uses Kahn's topological sorting algorithm.
    """
    graph, indegree, errors = _build_graph(
        task_ids,
        dependencies
    )

    queue = deque(
        task_id
        for task_id, degree in indegree.items()
        if degree == 0
    )

    visited = 0

    while queue:
        current = queue.popleft()
        visited += 1

        for successor in graph[current]:
            indegree[successor] -= 1

            if indegree[successor] == 0:
                queue.append(successor)

    has_cycle = visited != len(task_ids)

    if has_cycle:
        errors.append("Circular dependency detected.")

    return {
        "valid": not errors,
        "has_cycle": has_cycle,
        "errors": errors,
    }


def infer_domain_dependencies(
    tasks,
    domain_id="generic",
    existing_dependencies=None,
    min_confidence=0.80,
):
    """
    Infer dependencies using domain-profile rules.

    Input:
        tasks: flat list of task dictionaries
        domain_id: generic, healthcare, or another configured profile
        existing_dependencies: dependencies already identified by V7/V14

    Output:
        dependencies
        review_candidates
        validation
        domain_id
    """
    profile = load_domain_profile(domain_id)

    if not profile:
        raise ValueError(
            f"Could not load domain profile: {domain_id}"
        )

    rules = get_dependency_rules(profile)

    existing_dependencies = existing_dependencies or []

    task_ids = [_get_task_id(task) for task in tasks]

    if any(not task_id for task_id in task_ids):
        raise ValueError(
            "Every task must have a task_id, id, or taskId."
        )

    if len(task_ids) != len(set(task_ids)):
        raise ValueError("Duplicate task IDs detected.")

    task_lookup = {
        _get_task_id(task): task
        for task in tasks
    }

    # Preserve the existing V7/V14 dependencies.
    dependencies = [
        dict(dependency)
        for dependency in existing_dependencies
    ]

    existing_pairs = {
        (
            dependency.get("predecessor"),
            dependency.get("successor"),
        )
        for dependency in dependencies
    }

    review_candidates = []

    # Normalize task actions once.
    normalized_tasks = {}

    for task in tasks:
        task_id = _get_task_id(task)
        raw_action = _get_task_action(task)

        normalized_tasks[task_id] = {
            "action": _normalise_action(raw_action, profile),
            "objects": _get_task_objects(task),
            "context": _get_task_context(task),
        }

    for rule in rules:
        before_action = str(
            rule.get("before", "")
        ).lower()

        after_action = str(
            rule.get("after", "")
        ).lower()

        reason = rule.get(
            "reason",
            "Dependency inferred from domain rule."
        )

        if not before_action or not after_action:
            continue

        for predecessor_id, predecessor_data in normalized_tasks.items():
            if predecessor_data["action"] != before_action:
                continue

            for successor_id, successor_data in normalized_tasks.items():
                if predecessor_id == successor_id:
                    continue

                if successor_data["action"] != after_action:
                    continue

                pair = (predecessor_id, successor_id)

                if pair in existing_pairs:
                    continue

                compatibility = _objects_compatible(
                    predecessor_data["objects"],
                    successor_data["objects"],
                )

                if compatibility is False:
                    continue

                if compatibility is True:
                    confidence = 0.95
                    review_required = False
                    evidence = "Matching canonical actions and objects."

                else:
                    confidence = 0.65
                    review_required = True
                    evidence = (
                        "Actions match the domain rule, "
                        "but object compatibility is unknown."
                    )

                candidate = {
                    "predecessor": predecessor_id,
                    "successor": successor_id,
                    "dependency_type": "FS",
                    "confidence": confidence,
                    "reason": reason,
                    "inference_method": "domain_rule_v17_2",
                    "matched_contexts": [
                        before_action,
                        after_action,
                    ],
                    "evidence": evidence,
                }

                if confidence < min_confidence or review_required:
                    review_candidates.append(candidate)
                    continue

                # Check whether adding this edge creates a cycle.
                trial_dependencies = dependencies + [candidate]

                validation = validate_dependency_dag(
                    task_ids,
                    trial_dependencies,
                )

                if not validation["valid"]:
                    candidate["review_reason"] = (
                        "Adding this dependency would make "
                        "the dependency graph invalid."
                    )
                    review_candidates.append(candidate)
                    continue

                dependencies.append(candidate)
                existing_pairs.add(pair)

    final_validation = validate_dependency_dag(
        task_ids,
        dependencies,
    )

    return {
        "domain_id": domain_id,
        "dependencies": dependencies,
        "review_candidates": review_candidates,
        "validation": final_validation,
        "summary": {
            "task_count": len(tasks),
            "existing_dependency_count": len(
                existing_dependencies
            ),
            "total_dependency_count": len(dependencies),
            "new_domain_dependencies": (
                len(dependencies) - len(existing_dependencies)
            ),
            "review_required_count": len(review_candidates),
            "graph_valid": final_validation["valid"],
        },
    }
