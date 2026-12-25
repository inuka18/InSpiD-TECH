
"""
Version 3: Context-Aware Agile Task Decomposition

Uses the parent task's action, object and requirement context
to generate relevant implementation subtasks.

This is a rule-based context-aware baseline, not an ML model.
"""

import re


# --------------------------------------------------
# 1. CONTEXT IDENTIFICATION
# --------------------------------------------------

CONTEXT_KEYWORDS = {
    "image": [
        "image", "picture", "photo", "photograph",
        "profile picture", "profile photo", "avatar"
    ],

    "document": [
        "document", "pdf", "file", "report",
        "attachment", "spreadsheet"
    ],

    "account": [
        "account", "user account", "employee account",
        "customer account", "administrator account"
    ],

    "personal_information": [
        "personal information", "personal details",
        "contact details", "employee information",
        "customer information", "profile information"
    ],

    "email": [
        "email", "notification", "verification email",
        "email notification"
    ],

    "report": [
        "report", "sales report", "monthly report",
        "analytics report"
    ],

    "role": [
        "user role", "roles", "permission",
        "permissions", "access rights"
    ]
}


def normalize_text(text):
    """Normalize text for keyword matching."""

    return re.sub(
        r"\s+",
        " ",
        str(text).lower().strip()
    )


def identify_context(task):
    """
    Identify the context of a task using its object,
    task name and source requirement sentence.
    """

    task_text = normalize_text(
        " ".join([
            str(task.get("task_name", "")),
            str(task.get("description", ""))
        ])
    )

    detected_contexts = []

    for context, keywords in CONTEXT_KEYWORDS.items():

        if any(
            keyword in task_text
            for keyword in keywords
        ):
            detected_contexts.append(context)

    if not detected_contexts:
        source_sentence = normalize_text(
            task.get("source_sentence", "")
        )
        for context, keywords in CONTEXT_KEYWORDS.items():
            if any(
                keyword in source_sentence
                for keyword in keywords
            ):
                detected_contexts.append(context)

    # Use the most relevant context.
    # More specific contexts take priority.
    priority = [
        "image",
        "document",
        "personal_information",
        "account",
        "email",
        "report",
        "role"
    ]

    for context in priority:
        if context in detected_contexts:
            return context

    return "general"


# --------------------------------------------------
# 2. SUBTASK GENERATION RULES
# --------------------------------------------------

def get_subtask_templates(action, context):
    """
    Select subtask templates based on both action
    and identified requirement context.
    """

    # IMAGE UPLOAD
    if action == "upload" and context == "image":

        return [
            ("Design {object} upload interface", "UI/UX Designer"),
            ("Implement {object} upload API", "Backend Developer"),
            ("Validate image format, size and dimensions", "Backend Developer"),
            ("Store uploaded {object} in cloud storage", "DevOps Engineer"),
            ("Generate and display {object} preview", "Frontend Developer"),
            ("Test {object} upload functionality", "QA Engineer")
        ]

    # DOCUMENT UPLOAD
    if action == "upload" and context == "document":

        return [
            ("Design {object} upload interface", "UI/UX Designer"),
            ("Implement {object} upload API", "Backend Developer"),
            ("Validate PDF and document file types and sizes", "Backend Developer"),
            ("Store uploaded {object}", "Database Developer"),
            ("Implement uploaded {object} access and download", "Backend Developer"),
            ("Test {object} upload functionality", "QA Engineer")
        ]

    # ACCOUNT CREATION
    if action == "create" and context == "account":

        return [
            ("Design {object} registration interface", "UI/UX Designer"),
            ("Implement {object} creation API", "Backend Developer"),
            ("Validate account registration information", "Backend Developer"),
            ("Store {object} details", "Database Developer"),
            ("Implement account creation error handling", "Backend Developer"),
            ("Test {object} creation functionality", "QA Engineer")
        ]

    # PERSONAL INFORMATION UPDATE
    if action == "update" and context == "personal_information":

        return [
            ("Design {object} editing interface", "UI/UX Designer"),
            ("Implement {object} update API", "Backend Developer"),
            ("Validate updated information fields", "Backend Developer"),
            ("Update {object}", "Database Developer"),
            ("Display updated {object}", "Frontend Developer"),
            ("Test {object} update functionality", "QA Engineer")
        ]

    # EMAIL SENDING
    if action == "send" and context == "email":

        return [
            ("Configure email delivery service", "Backend Developer"),
            ("Implement {object} sending functionality", "Backend Developer"),
            ("Implement email delivery error handling", "Backend Developer"),
            ("Test {object} delivery functionality", "QA Engineer")
        ]

    # REPORT GENERATION
    if action == "generate" and context == "report":

        return [
            ("Identify data requirements for {object}", "Business Analyst"),
            ("Implement {object} data retrieval", "Backend Developer"),
            ("Implement {object} generation logic", "Backend Developer"),
            ("Design {object} output layout", "UI/UX Designer"),
            ("Display generated {object}", "Frontend Developer"),
            ("Test {object} generation functionality", "QA Engineer")
        ]

    # USER ROLE ASSIGNMENT
    if action == "assign" and context == "role":

        return [
            ("Define user role and permission rules", "Business Analyst"),
            ("Implement {object} assignment logic", "Backend Developer"),
            ("Store {object} information", "Database Developer"),
            ("Implement role-based access validation", "Backend Developer"),
            ("Test {object} assignment functionality", "QA Engineer")
        ]

    # GENERAL ACTION FALLBACKS
    # These are used when a specific context is unavailable.

    general_templates = {

        "create": [
            ("Design {object} interface", "UI/UX Designer"),
            ("Implement {object} creation logic", "Backend Developer"),
            ("Store {object} information", "Database Developer"),
            ("Test {object} creation functionality", "QA Engineer")
        ],

        "update": [
            ("Design {object} editing interface", "UI/UX Designer"),
            ("Implement {object} update logic", "Backend Developer"),
            ("Update {object}", "Database Developer"),
            ("Test {object} update functionality", "QA Engineer")
        ],

        "upload": [
            ("Design {object} upload interface", "UI/UX Designer"),
            ("Implement {object} upload functionality", "Backend Developer"),
            ("Validate uploaded {object}", "Backend Developer"),
            ("Store uploaded {object}", "Database Developer"),
            ("Test {object} upload functionality", "QA Engineer")
        ],

        "delete": [
            ("Implement {object} deletion logic", "Backend Developer"),
            ("Remove {object} from storage", "Database Developer"),
            ("Test {object} deletion functionality", "QA Engineer")
        ],

        "display": [
            ("Retrieve {object} data", "Backend Developer"),
            ("Design {object} display layout", "UI/UX Designer"),
            ("Implement {object} display interface", "Frontend Developer"),
            ("Test {object} display functionality", "QA Engineer")
        ],

        "generate": [
            ("Implement {object} generation logic", "Backend Developer"),
            ("Prepare {object} output", "Backend Developer"),
            ("Test {object} generation functionality", "QA Engineer")
        ],

        "verify": [
            ("Implement {object} verification logic", "Backend Developer"),
            ("Handle verification results", "Backend Developer"),
            ("Test {object} verification functionality", "QA Engineer")
        ],

        "approve": [
            ("Implement {object} approval workflow", "Backend Developer"),
            ("Develop {object} approval interface", "Frontend Developer"),
            ("Test {object} approval functionality", "QA Engineer")
        ],

        "reject": [
            ("Implement {object} rejection workflow", "Backend Developer"),
            ("Develop {object} rejection interface", "Frontend Developer"),
            ("Test {object} rejection functionality", "QA Engineer")
        ],

        "assign": [
            ("Implement {object} assignment logic", "Backend Developer"),
            ("Develop {object} assignment interface", "Frontend Developer"),
            ("Test {object} assignment functionality", "QA Engineer")
        ],

        "validate": [
            ("Identify validation rules for {object}", "Business Analyst"),
            ("Implement {object} validation logic", "Backend Developer"),
            ("Test {object} validation functionality", "QA Engineer")
        ],

        "store": [
            ("Design storage structure for {object}", "Database Developer"),
            ("Implement {object} storage operations", "Database Developer"),
            ("Test {object} storage functionality", "QA Engineer")
        ],

        "send": [
            ("Configure delivery service for {object}", "Backend Developer"),
            ("Implement {object} sending functionality", "Backend Developer"),
            ("Test {object} delivery functionality", "QA Engineer")
        ]
    }

    return general_templates.get(action)


# --------------------------------------------------
# 3. OBJECT EXTRACTION
# --------------------------------------------------

def extract_object(task):
    """
    Extract the object from the original task description.
    """

    description = task.get("description", "")

    match = re.search(
        r"\bto\s+\w+\s+(.+?)[.]?$",
        description.strip(),
        re.IGNORECASE
    )

    if match:
        return match.group(1).strip(" .")

    return task.get("task_name", "required functionality")


def clean_object(object_text):
    """Clean object text."""

    cleaned = normalize_text(object_text)

    cleaned = re.sub(
        r"^(their|his|her|your|our|my|its)\s+",
        "",
        cleaned
    )

    cleaned = re.sub(
        r"\bpdf documents\b",
        "PDF document",
        cleaned,
        flags=re.IGNORECASE
    )
    cleaned = re.sub(
        r"\bpdf\b",
        "PDF",
        cleaned,
        flags=re.IGNORECASE
    )

    return cleaned.strip(" .")


# --------------------------------------------------
# 4. DUPLICATE REMOVAL
# --------------------------------------------------

def remove_duplicate_subtasks(subtasks):
    """Remove duplicate subtask names."""

    unique_subtasks = []
    seen = set()

    for subtask in subtasks:

        key = normalize_text(subtask["task_name"])

        if key not in seen:
            seen.add(key)
            unique_subtasks.append(subtask)

    return unique_subtasks


# --------------------------------------------------
# 5. MAIN DECOMPOSITION FUNCTION
# --------------------------------------------------

def decompose_task_contextually(task):
    """
    Generate context-aware subtasks for one parent task.
    """

    action = normalize_text(
        task.get("source_action", "")
    )

    context = identify_context(task)

    object_text = clean_object(
        extract_object(task)
    )

    templates = get_subtask_templates(
        action,
        context
    )

    # If no decomposition rules exist,
    # retain the original task.
    if not templates:

        return [{
            **task,
            "parent_task_id": task.get("task_id"),
            "subtask_type": "original_task",
            "identified_context": context
        }]

    subtasks = []

    for index, (template, role) in enumerate(
        templates,
        start=1
    ):

        task_name = template.format(
            object=object_text
        )

        subtasks.append({

            "task_id": (
                f'{task.get("task_id", "T001")}-S{index:02d}'
            ),

            "parent_task_id": task.get("task_id"),

            "requirement_id": task.get("requirement_id"),

            "task_name": task_name,

            "description": (
                f"Complete the activity: {task_name}."
            ),

            "required_roles": [role],

            "priority": task.get("priority", "Medium"),

            "source_action": action,

            "source_sentence": task.get("source_sentence", ""),

            "identified_context": context,

            "subtask_type": "context_aware_generated",

            "depends_on": (
                [subtasks[-1]["task_id"]]
                if subtasks
                else []
            ),

            "status": "Pending Review"
        })

    return remove_duplicate_subtasks(subtasks)


# --------------------------------------------------
# 6. MULTIPLE TASK DECOMPOSITION
# --------------------------------------------------

def decompose_tasks_contextually(tasks):
    """
    Decompose multiple parent tasks.
    """

    all_subtasks = []

    for task in tasks:

        subtasks = decompose_task_contextually(task)

        all_subtasks.extend(subtasks)

    return all_subtasks
