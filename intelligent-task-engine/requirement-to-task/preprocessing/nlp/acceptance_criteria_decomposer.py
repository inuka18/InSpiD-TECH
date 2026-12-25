
import re
from nlp.acceptance_criteria_normalizer import (
    normalize_acceptance_criteria
)

CRITERION_PATTERNS = [
    {
        "pattern": r"\b(validat|check|verif|confirm)\w*\b",
        "action": "validate",
        "task": "Validate {target}",
        "role": ["Backend Developer", "QA Engineer"]
    },
    {
        "pattern": r"\b(display|show|view|present)\w*\b",
        "action": "display",
        "task": "Display {target}",
        "role": ["Frontend Developer"]
    },
    {
        "pattern": r"\b(store|save|persist|record)\w*\b",
        "action": "store",
        "task": "Store {target}",
        "role": ["Backend Developer", "Database Developer"]
    },
    {
        "pattern": r"\b(upload|attach|submit)\w*\b",
        "action": "upload",
        "task": "Upload {target}",
        "role": ["Frontend Developer", "Backend Developer"]
    },
    {
        "pattern": r"\b(generate|produce|prepare)\w*\b",
        "action": "generate",
        "task": "Generate {target}",
        "role": ["Backend Developer"]
    },
    {
        "pattern": r"\b(send|deliver|dispatch)\w*\b",
        "action": "send",
        "task": "Send {target}",
        "role": ["Backend Developer"]
    },
    {
        "pattern": r"\b(create|register|add)\w*\b",
        "action": "create",
        "task": "Create {target}",
        "role": ["Backend Developer", "Frontend Developer"]
    },
    {
        "pattern": r"\b(assign|allocate|appoint)\w*\b",
        "action": "assign",
        "task": "Assign {target}",
        "role": ["Backend Developer"]
    },
    {
        "pattern": r"\b(update|modify|edit|change)\w*\b",
        "action": "update",
        "task": "Update {target}",
        "role": ["Backend Developer", "Frontend Developer"]
    },
    {
        "pattern": r"\b(delete|remove|erase)\w*\b",
        "action": "delete",
        "task": "Delete {target}",
        "role": ["Backend Developer"]
    }
]


def normalize(text):
    return re.sub(r"\s+", " ", str(text).lower()).strip()


def extract_target(criterion):
    """
    Extract the target object without repeating the action.
    """

    text = normalize(criterion)

    # Remove common requirement subjects.
    text = re.sub(
        r"^(the\s+system|system|users|user|customers|"
        r"administrators|administrator|admins|admin|"
        r"managers|manager)\s+",
        "",
        text
    )

    # Remove modal and supporting words.
    text = re.sub(
        r"\b(can|must|shall|should|successfully|allow|"
        r"allows|able|to)\b",
        "",
        text
    )

    # Remove leading action verbs to avoid duplicate task names.
    action_words = (
        r"create|register|add|update|modify|edit|change|"
        r"delete|remove|erase|assign|allocate|appoint|"
        r"validate|check|verify|confirm|display|show|view|"
        r"present|store|save|persist|record|upload|attach|"
        r"submit|generate|produce|prepare|send|deliver|dispatch"
    )

    text = re.sub(
        rf"^\s*(?:{action_words})\w*\b",
        "",
        text
    )

    # Remove leading articles and clean whitespace.
    text = re.sub(r"^\s*(a|an|the)\s+", "", text)
    text = re.sub(r"\s+", " ", text).strip(" .")

    return text or "required functionality"


def identify_required_work(criterion):
    text = normalize(criterion)

    for item in CRITERION_PATTERNS:
        if re.search(item["pattern"], text):
            return {
                "action": item["action"],
                "task_template": item["task"],
                "recommended_roles": item["role"]
            }

    return None


def existing_task_covers_action(task, action):
    """
    Check whether an existing subtask already covers
    the action required by the acceptance criterion.
    """

    task_text = normalize(
        task.get("subtask_name", "")
        + " "
        + task.get("description", "")
    )

    action_synonyms = {
        "validate": ["validate", "check", "verify", "confirm"],
        "display": ["display", "show", "view", "present"],
        "store": ["store", "save", "persist", "record"],
        "upload": ["upload", "attach", "submit"],
        "generate": ["generate", "produce", "prepare"],
        "send": ["send", "deliver", "dispatch"],
        "create": ["create", "register", "add"],
        "update": ["update", "modify", "edit", "change"],
        "delete": ["delete", "remove", "erase"]
    }

    synonyms = action_synonyms.get(action, [action])

    return any(
        re.search(r"\b" + re.escape(word) + r"\w*\b", task_text)
        for word in synonyms
    )


def decompose_acceptance_criteria(
    requirement_id,
    tasks,
    acceptance_criteria
):
    recommendations = []
    covered = []
    needs_review = []

    normalized_criteria = normalize_acceptance_criteria(
        acceptance_criteria,
        requirement_id
    )

    for criterion_item in normalized_criteria:

        criterion_id = criterion_item["criterion_id"]
        criterion = criterion_item["description"]

        required_work = identify_required_work(criterion)

        if required_work is None:
            needs_review.append({
                "criterion_id": criterion_id,
                "criterion": criterion,
                "reason": "Could not identify the required action",
                "review_status": "human_review_required"
            })
            continue

        matching_tasks = []

        for task in tasks:
            subtasks = task.get("subtasks", [])

            for subtask in subtasks:
                if existing_task_covers_action(
                    subtask,
                    required_work["action"]
                ):
                    matching_tasks.append(subtask)

        if matching_tasks:
            covered.append({
                "criterion_id": criterion_id,
                "criterion": criterion,
                "required_action": required_work["action"],
                "covered_by": [
                    item["subtask_id"]
                    for item in matching_tasks
                ],
                "coverage_status": "potentially_covered"
            })

        else:
            target = extract_target(criterion)

            recommendations.append({
                "suggested_subtask_id": (
                    f"{requirement_id}-V12-S"
                    f"{len(recommendations) + 1:03d}"
                ),
                "criterion_id": criterion_id,
                "subtask_name": required_work["task_template"].format(
                    target=target
                ),
                "description": (
                    f"Implement the work needed to satisfy: {criterion}"
                ),
                "required_action": required_work["action"],
                "recommended_roles": required_work["recommended_roles"],
                "acceptance_criteria": [criterion],
                "depends_on": [],
                "review_status": "suggested_not_approved"
            })

    return {
        "requirement_id": requirement_id,
        "coverage_summary": {
            "total_criteria": (
                len(covered) + len(recommendations) + len(needs_review)
            ),
            "potentially_covered": len(covered),
            "additional_subtasks_recommended": len(recommendations),
            "needs_human_review": len(needs_review)
        },
        "covered_criteria": covered,
        "recommended_subtasks": recommendations,
        "criteria_needing_review": needs_review
    }
