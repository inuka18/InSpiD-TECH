
import re
from collections import Counter


# ============================================================
# V16: UNIVERSAL TASK QUALITY EVALUATOR
# Rule-based, explainable task quality assessment
# ============================================================

GENERIC_ACTIONS = {
    "handle",
    "manage",
    "support",
    "process",
    "implement",
    "develop",
    "work",
    "deal",
    "perform",
    "do",
}

VAGUE_WORDS = {
    "properly",
    "efficiently",
    "effectively",
    "appropriately",
    "correctly",
    "easily",
    "quickly",
    "seamlessly",
    "user-friendly",
    "etc",
}

KNOWN_ACTIONS = {
    "create", "register", "validate", "verify", "check",
    "display", "show", "generate", "produce", "send",
    "deliver", "upload", "download", "store", "save",
    "update", "delete", "remove", "retrieve", "assign",
    "calculate", "search", "filter", "approve", "reject",
    "manage", "process", "review", "track", "monitor",
    "export", "import", "configure", "authenticate",
    "notify", "integrate", "test", "design", "build",
    "implement", "develop", "document", "protect",
    "encrypt", "backup", "restore", "schedule",
}

STOP_WORDS = {
    "the", "a", "an", "to", "of", "for", "and", "or",
    "in", "on", "at", "by", "with", "from", "as",
    "is", "are", "be", "been", "being", "this",
    "that", "these", "those", "system", "user",
    "task", "feature",
}


# ------------------------------------------------------------
# TEXT UTILITIES
# ------------------------------------------------------------

def normalize_text(value):
    if value is None:
        return ""

    value = str(value).lower().strip()
    value = re.sub(r"[^a-z0-9\s]", " ", value)
    value = re.sub(r"\s+", " ", value)

    return value


def tokenize(value):
    return [
        word
        for word in normalize_text(value).split()
        if word not in STOP_WORDS
    ]


def get_task_id(task):
    return (
        task.get("task_id")
        or task.get("suggested_subtask_id")
        or task.get("subtask_id")
        or task.get("id")
    )


def get_task_name(task):
    return (
        task.get("task_name")
        or task.get("suggested_subtask_name")
        or task.get("suggested_subtask")
        or task.get("subtask_name")
        or task.get("name")
        or ""
    )


def get_task_description(task):
    return (
        task.get("task_description")
        or task.get("description")
        or ""
    )


def get_task_roles(task):
    roles = (
        task.get("required_roles")
        or task.get("recommended_roles")
        or task.get("roles")
        or []
    )

    if isinstance(roles, str):
        return [roles] if roles.strip() else []

    if isinstance(roles, list):
        return [role for role in roles if role]

    return []


def get_task_content(task):
    parts = [
        get_task_name(task),
        get_task_description(task),
        task.get("source_action", ""),
        task.get("source_sentence", ""),
    ]

    objects = task.get("objects", [])
    if isinstance(objects, list):
        parts.extend(objects)
    elif objects:
        parts.append(str(objects))

    return " ".join(str(part) for part in parts if part)


# ------------------------------------------------------------
# ACTION AND OBJECT CHECKS
# ------------------------------------------------------------

def identify_action(text):
    words = normalize_text(text).split()

    for word in words:
        candidate = word

        if candidate.endswith("ies") and len(candidate) > 4:
            candidate = candidate[:-3] + "y"
        elif candidate.endswith("ing") and len(candidate) > 5:
            candidate = candidate[:-3]
        elif candidate.endswith("ed") and len(candidate) > 4:
            candidate = candidate[:-2]
        elif candidate.endswith("s") and len(candidate) > 4:
            candidate = candidate[:-1]

        if candidate in KNOWN_ACTIONS:
            return candidate

    return None


def identify_target(task):
    explicit_objects = task.get("objects", [])

    if isinstance(explicit_objects, str):
        explicit_objects = [explicit_objects]

    if isinstance(explicit_objects, list):
        valid_objects = [
            str(item).strip()
            for item in explicit_objects
            if str(item).strip()
        ]

        if valid_objects:
            return valid_objects

    text = get_task_name(task)

    action = task.get("source_action") or identify_action(text)

    words = tokenize(text)

    if action:
        action_tokens = set(tokenize(action))
        words = [word for word in words if word not in action_tokens]

    if words:
        return words

    return []


# ------------------------------------------------------------
# DUPLICATE AND SIMILARITY CHECKS
# ------------------------------------------------------------

def calculate_jaccard_similarity(text_a, text_b):
    set_a = set(tokenize(text_a))
    set_b = set(tokenize(text_b))

    if not set_a or not set_b:
        return 0.0

    return len(set_a & set_b) / len(set_a | set_b)


def find_duplicate_and_similar_tasks(tasks, similarity_threshold=0.85):
    exact_duplicates = []
    similar_pairs = []

    normalized_names = {}

    for index, task in enumerate(tasks):
        name = normalize_text(get_task_name(task))

        if not name:
            continue

        if name in normalized_names:
            exact_duplicates.append({
                "task_ids": [
                    get_task_id(tasks[normalized_names[name]]),
                    get_task_id(task),
                ],
                "task_name": get_task_name(task),
                "issue": "duplicate_task_name",
            })
        else:
            normalized_names[name] = index

    for i in range(len(tasks)):
        for j in range(i + 1, len(tasks)):
            name_a = get_task_name(tasks[i])
            name_b = get_task_name(tasks[j])

            if not name_a or not name_b:
                continue

            similarity = calculate_jaccard_similarity(
                name_a,
                name_b,
            )

            if similarity >= similarity_threshold:
                if normalize_text(name_a) != normalize_text(name_b):
                    similar_pairs.append({
                        "task_ids": [
                            get_task_id(tasks[i]),
                            get_task_id(tasks[j]),
                        ],
                        "task_names": [name_a, name_b],
                        "similarity": round(similarity, 2),
                        "issue": "possible_similar_tasks",
                    })

    return exact_duplicates, similar_pairs


# ------------------------------------------------------------
# INDIVIDUAL TASK EVALUATION
# ------------------------------------------------------------

def evaluate_single_task(task, duplicate_ids=None):
    duplicate_ids = duplicate_ids or set()

    issues = []
    recommendations = []

    task_id = get_task_id(task)
    task_name = get_task_name(task)
    description = get_task_description(task)
    roles = get_task_roles(task)

    # 1. Task ID
    if not task_id:
        issues.append({
            "code": "missing_task_id",
            "severity": "error",
            "message": "Task does not have a stable ID.",
        })
        recommendations.append("Generate a unique task ID.")

    elif str(task_id) in duplicate_ids:
        issues.append({
            "code": "duplicate_task_id",
            "severity": "error",
            "message": "Task ID is duplicated.",
        })
        recommendations.append("Assign a unique task ID.")

    # 2. Task name
    if not task_name.strip():
        issues.append({
            "code": "missing_task_name",
            "severity": "error",
            "message": "Task name is missing.",
        })
        recommendations.append("Provide a clear task name.")

    elif len(task_name.split()) < 2:
        issues.append({
            "code": "short_task_name",
            "severity": "warning",
            "message": "Task name may not explain the work clearly.",
        })
        recommendations.append(
            "Use an action and a meaningful target in the task name."
        )

    # 3. Action
    action = (
        task.get("source_action")
        or identify_action(task_name)
    )

    if task_name and not action:
        issues.append({
            "code": "missing_recognized_action",
            "severity": "warning",
            "message": "No recognized action was found in the task name.",
        })
        recommendations.append(
            "Start the task name with a clear action such as create, "
            "validate, update, or generate."
        )

    # 4. Generic action
    first_word = normalize_text(task_name).split()

    if first_word and first_word[0] in GENERIC_ACTIONS:
        issues.append({
            "code": "generic_action",
            "severity": "warning",
            "message": "Task starts with a broad or generic action.",
        })
        recommendations.append(
            "Replace the generic action with a specific activity."
        )

    # 5. Target/object
    target = identify_target(task)

    if task_name and action and not target:
        issues.append({
            "code": "missing_target",
            "severity": "warning",
            "message": "The task does not identify a clear target.",
        })
        recommendations.append(
            "Specify what the action will operate on."
        )

    # 6. Description
    if not description.strip():
        issues.append({
            "code": "missing_description",
            "severity": "warning",
            "message": "Task description is missing.",
        })
        recommendations.append(
            "Add a short description explaining the expected work."
        )

    # 7. Vague words
    full_text = normalize_text(
        task_name + " " + description
    )

    found_vague_words = [
        word for word in VAGUE_WORDS
        if word in full_text
    ]

    if found_vague_words:
        issues.append({
            "code": "vague_wording",
            "severity": "review",
            "message": "Task contains vague wording.",
            "matched_words": found_vague_words,
        })
        recommendations.append(
            "Replace vague wording with measurable or specific details."
        )

    # 8. Resource role
    if not roles:
        issues.append({
            "code": "missing_resource_role",
            "severity": "warning",
            "message": "No resource role has been recommended.",
        })
        recommendations.append(
            "Recommend a suitable role or request human assignment."
        )

    # 9. Requirement traceability
    requirement_id = (
        task.get("requirement_id")
        or task.get("source_requirement_id")
    )

    parent_id = (
        task.get("parent_task_id")
        or task.get("parent_id")
    )

    if not requirement_id and not parent_id:
        issues.append({
            "code": "missing_traceability",
            "severity": "review",
            "message": "Task is not linked to a requirement or parent task.",
        })
        recommendations.append(
            "Link the task to its originating requirement or parent task."
        )

    # 10. Acceptance criteria status
    coverage_status = task.get("coverage_status")

    if coverage_status in {
        "not_covered",
        "needs_review",
        "partially_covered",
    }:
        issues.append({
            "code": "acceptance_criteria_coverage",
            "severity": "review",
            "message": (
                "Acceptance criteria coverage is incomplete "
                "or requires review."
            ),
            "coverage_status": coverage_status,
        })
        recommendations.append(
            "Review the linked acceptance criteria and update task coverage."
        )

    # --------------------------------------------------------
    # QUALITY SCORE
    # --------------------------------------------------------

    score = 100

    penalties = {
        "error": 40,
        "warning": 10,
        "review": 5,
    }

    for issue in issues:
        score -= penalties.get(issue["severity"], 0)

    score = max(0, min(100, score))

    has_error = any(
        issue["severity"] == "error"
        for issue in issues
    )

    has_review = any(
        issue["severity"] == "review"
        for issue in issues
    )

    if has_error:
        decision = "reject"
    elif issues:
        decision = "needs_review"
    else:
        decision = "pass"

    if score >= 85 and decision == "pass":
        quality_level = "high"
    elif score >= 65:
        quality_level = "medium"
    else:
        quality_level = "low"

    return {
        "task_id": task_id,
        "task_name": task_name,
        "quality_score": score,
        "quality_level": quality_level,
        "decision": decision,
        "issues": issues,
        "recommendations": recommendations,
        "review_required": bool(issues),
        "detected_action": action,
        "detected_targets": target,
        "recommended_roles": roles,
    }


# ------------------------------------------------------------
# MAIN V16 EVALUATOR
# ------------------------------------------------------------

def evaluate_task_quality(
    tasks,
    similar_task_threshold=0.85,
):
    if not isinstance(tasks, list):
        raise TypeError("tasks must be provided as a list.")

    if not tasks:
        return {
            "version": "V16",
            "total_tasks": 0,
            "task_evaluations": [],
            "duplicate_tasks": [],
            "similar_tasks": [],
            "summary": {
                "passed": 0,
                "needs_review": 0,
                "rejected": 0,
            },
        }

    if not all(isinstance(task, dict) for task in tasks):
        raise TypeError("Every task must be a dictionary.")

    # Find duplicate IDs
    id_counts = Counter(
        str(get_task_id(task))
        for task in tasks
        if get_task_id(task)
    )

    duplicate_ids = {
        task_id
        for task_id, count in id_counts.items()
        if count > 1
    }

    # Evaluate individual tasks
    evaluations = [
        evaluate_single_task(task, duplicate_ids)
        for task in tasks
    ]

    # Evaluate duplicate and similar task names
    duplicates, similar = find_duplicate_and_similar_tasks(
        tasks,
        similarity_threshold=similar_task_threshold,
    )

    # Add duplicate-name findings to individual evaluations
    duplicate_task_ids = {
        str(task_id)
        for item in duplicates
        for task_id in item["task_ids"]
        if task_id is not None
    }

    for evaluation in evaluations:
        if str(evaluation["task_id"]) in duplicate_task_ids:
            evaluation["issues"].append({
                "code": "duplicate_task_name",
                "severity": "review",
                "message": "Another task has the same normalized name.",
            })

            evaluation["recommendations"].append(
                "Review whether the duplicate tasks should be merged."
            )

            evaluation["decision"] = "needs_review"
            evaluation["review_required"] = True

            evaluation["quality_score"] = max(
                0,
                evaluation["quality_score"] - 5
            )

    # Summary
    passed = sum(
        item["decision"] == "pass"
        for item in evaluations
    )

    needs_review = sum(
        item["decision"] == "needs_review"
        for item in evaluations
    )

    rejected = sum(
        item["decision"] == "reject"
        for item in evaluations
    )

    average_score = round(
        sum(item["quality_score"] for item in evaluations)
        / len(evaluations),
        2,
    )

    return {
        "version": "V16",
        "evaluation_method": "explainable_rule_based_quality_evaluation",
        "total_tasks": len(tasks),
        "average_quality_score": average_score,
        "task_evaluations": evaluations,
        "duplicate_tasks": duplicates,
        "similar_tasks": similar,
        "summary": {
            "passed": passed,
            "needs_review": needs_review,
            "rejected": rejected,
        },
        "automation_note": (
            "Quality scores are rule-based indicators. "
            "They do not prove semantic correctness. "
            "Human review is recommended before backlog approval."
        ),
    }
