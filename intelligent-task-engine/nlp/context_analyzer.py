
import re

from nlp.requirement_classifier import classify_requirement
from nlp.preprocessing import analyze_requirement


# ---------------------------------------------------------
# 1. CONTEXT KEYWORDS
# ---------------------------------------------------------

CONTEXT_KEYWORDS = {
    "authentication": [
        "login", "log in", "sign in", "sign up",
        "register", "password", "verification",
        "authentication", "account access"
    ],

   "user_management": [
    "user", "customer", "employee", "administrator",
    "manager", "account", "role"
    ],

    "image_management": [
        "image", "picture", "photo", "profile picture",
        "image upload", "image preview"
    ],

    "document_management": [
        "document", "file", "attachment", "pdf",
        "upload document", "download document"
    ],

    "reporting": [
        "report", "reports", "dashboard",
        "analytics", "summary", "sales report"
    ],

    "payment": [
        "payment", "transaction", "invoice",
        "billing", "refund", "checkout"
    ],

    "notification": [
        "email", "notification", "message",
        "alert", "verification email"
    ],

    "data_management": [
        "database", "data", "record",
        "store", "retrieve", "information"
    ],

    "leave_management": [
        "leave", "vacation", "absence",
        "leave request", "approve leave",
        "reject leave"
    ],

    "integration": [
        "api", "third party", "integration",
        "external service", "payment gateway"
    ]
}

# ---------------------------------------------------------
# CONTEXT WEIGHTS
# ---------------------------------------------------------

CONTEXT_WEIGHTS = {
    "authentication": 3,
    "user_management": 1,
    "image_management": 3,
    "document_management": 3,
    "reporting": 3,
    "payment": 4,
    "notification": 3,
    "data_management": 1,
    "leave_management": 4,
    "integration": 4
}


# ---------------------------------------------------------
# 2. ACTION CONTEXT
# ---------------------------------------------------------

ACTION_CONTEXT = {
    "create": "creation",
    "register": "registration",
    "upload": "upload",
    "download": "download",
    "update": "update",
    "delete": "deletion",
    "retrieve": "retrieval",
    "store": "storage",
    "save": "storage",
    "send": "communication",
    "generate": "generation",
    "display": "presentation",
    "show": "presentation",
    "verify": "verification",
    "validate": "validation",
    "approve": "approval",
    "reject": "rejection",
    "assign": "assignment",
    "search": "search",
    "filter": "filtering",
    "export": "export",
    "import": "import"
}


# ---------------------------------------------------------
# 3. TEXT NORMALIZATION
# ---------------------------------------------------------

def normalize_text(text):
    """
    Normalize text for context matching.
    """

    if not isinstance(text, str):
        return ""

    text = text.lower()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text)

    return text.strip()


# ---------------------------------------------------------
# 4. IDENTIFY BUSINESS CONTEXT
# ---------------------------------------------------------

def identify_context(text):
    """
    Identify possible business contexts using weighted
    keyword matching.

    Specific business terms receive higher weights than
    general terms such as customer, user, and account.
    """

    normalized = normalize_text(text)

    context_scores = {}

    for context, keywords in CONTEXT_KEYWORDS.items():

        score = 0
        matched_keywords = []

        for keyword in keywords:

            keyword_normalized = normalize_text(keyword)
            words = keyword_normalized.split()

            if not words:
                continue

            pattern = (
                r"\b"
                + r"\s+".join(
                    re.escape(word) for word in words[:-1]
                )
                + (r"\s+" if len(words) > 1 else "")
                + re.escape(words[-1])
                + r"s?\b"
            )

            if re.search(pattern, normalized):

                score += CONTEXT_WEIGHTS.get(context, 1)

                matched_keywords.append(keyword)

        if score > 0:

            context_scores[context] = {
                "score": score,
                "matched_keywords": matched_keywords
            }

    ranked_contexts = sorted(
        context_scores.items(),
        key=lambda item: item[1]["score"],
        reverse=True
    )

    if not ranked_contexts:
        primary_context = "general"
    else:
        primary_context = ranked_contexts[0][0]

    return {
        "primary_context": primary_context,
        "all_contexts": [
            context for context, details in ranked_contexts
        ],
        "context_scores": context_scores
    }


# ---------------------------------------------------------
# 5. ANALYZE ACTIONS
# ---------------------------------------------------------

def analyze_actions(requirement_text):
    """
    Reuse your existing Version 1 NLP action extraction.
    """

    extracted = analyze_requirement(requirement_text)

    if isinstance(extracted, dict):

        actions = extracted.get("actions", [])

        if not actions and "action" in extracted:
            actions = [extracted]

    elif isinstance(extracted, list):

        actions = extracted

    else:

        actions = []

    action_results = []

    for item in actions:

        if not isinstance(item, dict):
            continue

        action = item.get(
            "action",
            item.get("original_action", "")
        )

        action = str(action).lower()

        action_results.append({
            "action": action,
            "action_context": ACTION_CONTEXT.get(
                action,
                "general_operation"
            ),
            "objects": item.get("objects", []),
            "is_passive": item.get("is_passive", False),
            "sentence": item.get("sentence", "")
        })

    return action_results


# ---------------------------------------------------------
# 6. ACCEPTANCE CRITERIA ANALYSIS
# ---------------------------------------------------------

def analyze_acceptance_criteria(criteria):
    """
    Extract useful information from acceptance criteria.
    """

    results = []

    for index, criterion in enumerate(criteria, start=1):

        if not isinstance(criterion, str):
            continue

        criterion = criterion.strip()

        if not criterion:
            continue

        actions = analyze_actions(criterion)

        results.append({
            "criterion_id": f"AC-{index:03d}",
            "description": criterion,
            "extracted_actions": actions
        })

    return results


# ---------------------------------------------------------
# 7. COMPLETE CONTEXT ANALYSIS
# ---------------------------------------------------------

def analyze_requirement_context(requirement):

    requirement_text = requirement.get("description", "")

    acceptance_criteria = requirement.get(
        "acceptance_criteria",
        []
    )

    combined_text = requirement_text

    if acceptance_criteria:

        combined_text += " " + " ".join(
            str(item) for item in acceptance_criteria
        )

    # Version 8 classification
    classification = classify_requirement(combined_text)

    # Business context identification
    context_result = identify_context(combined_text)

    # NLP action and object extraction
    action_results = analyze_actions(requirement_text)

    # Acceptance criteria analysis
    criteria_results = analyze_acceptance_criteria(
        acceptance_criteria
    )

    return {
        "requirement_id": requirement.get("requirement_id"),

        "requirement_description": requirement_text,

        "classification": classification,

        "context_analysis": context_result,

        "action_analysis": action_results,

        "acceptance_criteria_analysis": criteria_results,

        "analysis_status": "completed"
    }
