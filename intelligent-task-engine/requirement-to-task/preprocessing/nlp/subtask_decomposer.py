
"""
Intelligent Agile Subtask Decomposition

Converts high-level development tasks into smaller,
action-specific implementation tasks.
"""

import re


SUBTASK_TEMPLATES = {

    "upload": [
        {
            "template": "Design {object} upload interface",
            "role": "UI/UX Designer"
        },
        {
            "template": "Implement {object} upload API",
            "role": "Backend Developer"
        },
        {
            "template": "Validate {object} format and size",
            "role": "Backend Developer"
        },
        {
            "template": "Store uploaded {object}",
            "role": "Database Developer"
        },
        {
            "template": "Display uploaded {object}",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} upload functionality",
            "role": "QA Engineer"
        }
    ],

    "create": [
        {
            "template": "Design {object} interface",
            "role": "UI/UX Designer"
        },
        {
            "template": "Implement {object} creation API",
            "role": "Backend Developer"
        },
        {
            "template": "Implement {object} data storage",
            "role": "Database Developer"
        },
        {
            "template": "Implement {object} validation",
            "role": "Backend Developer"
        },
        {
            "template": "Test {object} creation functionality",
            "role": "QA Engineer"
        }
    ],

    "update": [
        {
            "template": "Design {object} editing interface",
            "role": "UI/UX Designer"
        },
        {
            "template": "Implement {object} update API",
            "role": "Backend Developer"
        },
        {
            "template": "Implement {object} update database operations",
            "role": "Database Developer"
        },
        {
            "template": "Validate updated {object}",
            "role": "Backend Developer"
        },
        {
            "template": "Test {object} update functionality",
            "role": "QA Engineer"
        }
    ],

    "delete": [
        {
            "template": "Implement {object} deletion API",
            "role": "Backend Developer"
        },
        {
            "template": "Implement {object} deletion in the database",
            "role": "Database Developer"
        },
        {
            "template": "Implement deletion confirmation interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} deletion functionality",
            "role": "QA Engineer"
        }
    ],

    "display": [
        {
            "template": "Design {object} display layout",
            "role": "UI/UX Designer"
        },
        {
            "template": "Implement {object} data retrieval",
            "role": "Backend Developer"
        },
        {
            "template": "Develop {object} display interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} display functionality",
            "role": "QA Engineer"
        }
    ],

    "generate": [
        {
            "template": "Implement {object} generation logic",
            "role": "Backend Developer"
        },
        {
            "template": "Implement {object} data processing",
            "role": "Backend Developer"
        },
        {
            "template": "Develop {object} output interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} generation functionality",
            "role": "QA Engineer"
        }
    ],

    "send": [
        {
            "template": "Configure {object} delivery service",
            "role": "Backend Developer"
        },
        {
            "template": "Implement {object} sending functionality",
            "role": "Backend Developer"
        },
        {
            "template": "Handle {object} delivery errors",
            "role": "Backend Developer"
        },
        {
            "template": "Test {object} delivery functionality",
            "role": "QA Engineer"
        }
    ],

    "verify": [
        {
            "template": "Implement {object} verification logic",
            "role": "Backend Developer"
        },
        {
            "template": "Implement verification result handling",
            "role": "Backend Developer"
        },
        {
            "template": "Test {object} verification functionality",
            "role": "QA Engineer"
        }
    ],

    "approve": [
        {
            "template": "Implement {object} approval workflow",
            "role": "Backend Developer"
        },
        {
            "template": "Develop {object} approval interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} approval functionality",
            "role": "QA Engineer"
        }
    ],

    "reject": [
        {
            "template": "Implement {object} rejection workflow",
            "role": "Backend Developer"
        },
        {
            "template": "Develop {object} rejection interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} rejection functionality",
            "role": "QA Engineer"
        }
    ],

    "assign": [
        {
            "template": "Implement {object} assignment logic",
            "role": "Backend Developer"
        },
        {
            "template": "Develop {object} assignment interface",
            "role": "Frontend Developer"
        },
        {
            "template": "Test {object} assignment functionality",
            "role": "QA Engineer"
        }
    ],

    "validate": [
        {
            "template": "Identify validation rules for {object}",
            "role": "Business Analyst"
        },
        {
            "template": "Implement {object} validation logic",
            "role": "Backend Developer"
        },
        {
            "template": "Test {object} validation functionality",
            "role": "QA Engineer"
        }
    ],

    "store": [
        {
            "template": "Design database structure for {object}",
            "role": "Database Developer"
        },
        {
            "template": "Implement {object} storage operations",
            "role": "Database Developer"
        },
        {
            "template": "Test {object} storage functionality",
            "role": "QA Engineer"
        }
    ]
}


def clean_object(object_text):
    """Remove unnecessary pronouns and normalize text."""

    cleaned = re.sub(
        r"^(their|his|her|your|our|my|its)\s+",
        "",
        object_text.strip().lower()
    )

    return cleaned.strip()


def decompose_task(task):
    """
    Decompose a high-level task into smaller subtasks.

    If no decomposition template exists, retain the
    original task instead of generating unrelated tasks.
    """

    action = task.get("source_action", "").lower()

    object_text = task.get("task_name", "")

    # Get the original object from the task description.
    description = task.get("description", "")

    match = re.search(
        r"to\s+\w+\s+(.+?)\.",
        description,
        re.IGNORECASE
    )

    if match:
        object_text = match.group(1)

    object_text = clean_object(object_text)

    templates = SUBTASK_TEMPLATES.get(action)

    if not templates:
        return [{
            **task,
            "subtask_type": "original_task",
            "parent_task_id": task.get("task_id")
        }]

    subtasks = []

    for index, template_data in enumerate(templates, start=1):

        subtask_name = template_data["template"].format(
            object=object_text
        )

        subtasks.append({

            "task_id": (
                f'{task.get("task_id", "T001")}-S{index:02d}'
            ),

            "parent_task_id": task.get("task_id"),

            "requirement_id": task.get("requirement_id"),

            "task_name": subtask_name,

            "description": (
                f"Complete the activity: {subtask_name}."
            ),

            "required_roles": [
                template_data["role"]
            ],

            "priority": task.get("priority", "Medium"),

            "source_action": action,

            "subtask_type": "generated",

            "status": "Pending Review"
        })

    return subtasks


def decompose_tasks(tasks):
    """Decompose a list of high-level tasks."""

    all_subtasks = []

    for task in tasks:
        subtasks = decompose_task(task)
        all_subtasks.extend(subtasks)

    return all_subtasks
