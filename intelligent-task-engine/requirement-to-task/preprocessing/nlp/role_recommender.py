
ROLE_KEYWORDS = {
    "Backend Developer": [
    "api", "backend", "business logic",
    "authentication", "verification",
    "email notification", "server",
    "process", "validate", "send",
    "email address verification"
],
    "Frontend Developer": [
        "frontend", "user interface", "display", "screen",
        "page", "form", "button", "dashboard"
    ],
    "UI/UX Designer": [
        "design", "wireframe", "user experience",
        "prototype", "layout", "visual"
    ],
    "Database Developer": [
        "database", "store", "save", "schema",
        "table", "record", "query", "data structure"
    ],
   "QA Engineer": [
    "test", "testing", "test case",
    "software testing", "bug",
    "quality assurance", "acceptance criteria"
    ],
    "DevOps Engineer": [
        "deploy", "deployment", "server configuration",
        "ci/cd", "pipeline", "infrastructure"
    ]
}


def recommend_roles(task):
    """
    Recommend suitable development roles using
    task name, description and source action.
    """

    task_name = task.get("task_name", "")
    description = task.get("description", "")
    source_action = task.get("source_action", "")

    task_text = (
        task_name + " " +
        description + " " +
        source_action
    ).lower()

    role_scores = {}

    for role, keywords in ROLE_KEYWORDS.items():

        score = 0
        matched_keywords = []

        for keyword in keywords:

            if keyword in task_text:
                score += 1
                matched_keywords.append(keyword)

        if score > 0:
            role_scores[role] = {
                "score": score,
                "matched_keywords": matched_keywords
            }

    if not role_scores:
        return {
            "recommended_roles": ["Backend Developer"],
            "recommendation_method": "default_fallback",
            "explanation": "No matching role keywords found. Manual review recommended."
        }

    # Sort roles by matching keyword count
    sorted_roles = sorted(
        role_scores.items(),
        key=lambda item: item[1]["score"],
        reverse=True
    )

    # Keep roles with the highest score
    highest_score = sorted_roles[0][1]["score"]

    selected_roles = [
        role for role, details in sorted_roles
        if details["score"] == highest_score
    ]

    explanations = []

    for role in selected_roles:
        keywords = role_scores[role]["matched_keywords"]

        explanations.append({
            "role": role,
            "matched_keywords": keywords
        })

    return {
        "recommended_roles": selected_roles,
        "recommendation_method": "keyword_based",
        "explanation": explanations
    }


def recommend_roles_for_tasks(tasks):

    updated_tasks = []

    for task in tasks:

        recommendation = recommend_roles(task)

        updated_task = task.copy()

        updated_task["required_roles"] = (
            recommendation["recommended_roles"]
        )

        updated_task["role_recommendation"] = recommendation

        updated_tasks.append(updated_task)

    return updated_tasks
