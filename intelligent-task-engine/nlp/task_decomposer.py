
import re

from nlp.preprocessing import analyze_requirement


ACTION_TASK_MAPPING = {
    "create": {
        "template": "Develop {object} creation functionality",
        "role": "Backend Developer"
    },
    "register": {
        "template": "Develop {object} registration functionality",
        "role": "Backend Developer"
    },
    "validate": {
        "template": "Implement {object} validation",
        "role": "Backend Developer"
    },
    "verify": {
        "template": "Implement {object} verification functionality",
        "role": "Backend Developer"
    },
    "store": {
        "template": "Implement {object} data storage",
        "role": "Database Developer"
    },
    "save": {
        "template": "Implement {object} data storage",
        "role": "Database Developer"
    },
    "update": {
        "template": "Develop {object} update functionality",
        "role": "Backend Developer"
    },
    "delete": {
        "template": "Develop {object} deletion functionality",
        "role": "Backend Developer"
    },
    "retrieve": {
        "template": "Develop {object} retrieval functionality",
        "role": "Backend Developer"
    },
    "assign": {
        "template": "Develop {object} assignment functionality",
        "role": "Backend Developer"
    },
    "upload": {
        "template": "Implement {object} upload functionality",
        "role": "Backend Developer"
    },
    "approve": {
        "template": "Develop {object} approval functionality",
        "role": "Backend Developer"
    },
    "reject": {
        "template": "Develop {object} rejection functionality",
        "role": "Backend Developer"
    },
    "send": {
        "template": "Implement {object} delivery functionality",
        "role": "Backend Developer"
    },
    "generate": {
        "template": "Develop {object} generation functionality",
        "role": "Backend Developer"
    },
    "calculate": {
        "template": "Implement {object} calculation functionality",
        "role": "Backend Developer"
    },
    "display": {
        "template": "Develop {object} display functionality",
        "role": "Frontend Developer"
    },
    "show": {
        "template": "Develop {object} display functionality",
        "role": "Frontend Developer"
    }
}


def clean_object(text):
    """Clean extracted object text."""

    cleaned = re.sub(
        r"^(their|his|her|your|our|my|its)\s+",
        "",
        text.strip().lower()
    )

    if cleaned.endswith("addresses"):
        cleaned = re.sub(r"addresses$", "address", cleaned)

    return cleaned


def generate_tasks(requirement):
    """
    Generate task suggestions using extracted
    action-object relationships.
    """

    description = requirement.get("description", "")

    criteria = requirement.get(
        "acceptance_criteria", []
    )

    full_text = description + ". " + ". ".join(criteria)

    analysis = analyze_requirement(full_text)

    generated_tasks = []
    seen_tasks = set()

    for activity in analysis["actions"]:

        action = activity["action"]
        objects = activity["objects"]

        mapping = ACTION_TASK_MAPPING.get(action)

        if mapping is None:
            continue

        if not objects:
            objects = ["required functionality"]

        for obj in objects:

            obj = clean_object(obj)

            if not obj:
                continue

            task_name = mapping["template"].format(
                object=obj
            )

            task_key = task_name.lower()

            if task_key in seen_tasks:
                continue

            task_id = f"T{len(generated_tasks) + 1:03d}"

            generated_tasks.append({
                "task_id": task_id,
                "requirement_id": requirement.get(
                    "requirement_id"
                ),
                "task_name": task_name,
                "description": (
                    f"Implement the functionality to "
                    f"{action} {obj}."
                ),
                "required_roles": [mapping["role"]],
                "priority": requirement.get(
                    "priority", "Medium"
                ),
                "source_sentence": activity["sentence"],
                "source_action": action,
                "is_passive": activity["is_passive"],
                "status": "Pending Review"
            })

            seen_tasks.add(task_key)

    # Fallback if no supported action is found
    if not generated_tasks:

        generated_tasks.append({
            "task_id": "T001",
            "requirement_id": requirement.get(
                "requirement_id"
            ),
            "task_name": "Analyze and decompose requirement",
            "description": (
                "Review the requirement and identify "
                "implementation activities."
            ),
            "required_roles": ["Business Analyst"],
            "priority": requirement.get(
                "priority", "Medium"
            ),
            "status": "Pending Review"
        })

    return {
        "nlp_analysis": analysis,
        "tasks": generated_tasks
    }
