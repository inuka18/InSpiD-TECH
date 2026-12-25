
import re
from nlp.acceptance_criteria_normalizer import (
    normalize_acceptance_criteria
)

# ---------------------------------------------------------
# V13: ACCEPTANCE CRITERIA COVERAGE INTELLIGENCE
# ---------------------------------------------------------

ACTION_SYNONYMS = {
    "validate": [
        "validate", "check", "verify", "confirm", "ensure"
    ],
    "display": [
        "display", "show", "view", "present"
    ],
    "store": [
        "store", "save", "persist", "record"
    ],
    "upload": [
        "upload", "attach", "submit"
    ],
    "generate": [
        "generate", "produce", "prepare"
    ],
    "send": [
        "send", "deliver", "dispatch"
    ],
    "create": [
        "create", "register", "add"
    ],
    "update": [
        "update", "modify", "edit", "change"
    ],
    "delete": [
        "delete", "remove", "erase"
    ],
    "process": [
        "process", "handle", "execute"
    ],
    "approve": [
        "approve", "authorize", "accept"
    ],
    "reject": [
        "reject", "decline", "deny"
    ],
    "assign": [
        "assign", "allocate"
    ],
    "search": [
        "search", "find", "locate"
    ],
    "download": [
        "download", "retrieve"
    ]
}


ACTION_PATTERNS = [
    (r"\b(validat|check|verif|confirm|ensur)\w*\b", "validate"),
    (r"\b(display|show|view|present)\w*\b", "display"),
    (r"\b(store|save|persist|record)\w*\b", "store"),
    (r"\b(upload|attach|submit)\w*\b", "upload"),
    (r"\b(generate|produce|prepare)\w*\b", "generate"),
    (r"\b(send|deliver|dispatch)\w*\b", "send"),
    (r"\b(create|register|add)\w*\b", "create"),
    (r"\b(update|modify|edit|change)\w*\b", "update"),
    (r"\b(delete|remove|erase)\w*\b", "delete"),
    (r"\b(process|handle|execute)\w*\b", "process"),
    (r"\b(approve|authorize|accept)\w*\b", "approve"),
    (r"\b(reject|decline|deny)\w*\b", "reject"),
    (r"\b(assign|allocate)\w*\b", "assign"),
    (r"\b(search|find|locate)\w*\b", "search"),
    (r"\b(download|retrieve)\w*\b", "download")
]


# Words that usually do not describe the actual work.
STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "to", "of",
    "in", "on", "at", "by", "for", "from", "with",
    "into", "through", "within", "during", "after",
    "before", "when", "where", "while", "if", "then",
    "system", "user", "users", "customer", "customers",
    "administrator", "administrators", "manager", "managers",
    "must", "shall", "should", "can", "could", "will",
    "would", "may", "might", "be", "is", "are", "was",
    "were", "been", "being", "successfully", "properly",
    "able", "allow", "allows", "allowed", "ensure",
    "that", "this", "these", "those", "it", "its",
    "their", "they", "them", "as", "such", "all",
    "each", "every", "any", "required", "functionality"
}


# ---------------------------------------------------------
# 1. TEXT NORMALIZATION
# ---------------------------------------------------------

def normalize(text):
    if not isinstance(text, str):
        return ""

    return re.sub(r"\s+", " ", text.lower()).strip()


def tokenize(text):
    """
    Extract meaningful words and numbers.

    Numbers are retained because conditions such as
    'maximum 5 MB' can be important acceptance criteria.
    """

    text = normalize(text)

    tokens = re.findall(
        r"[a-z]+(?:'[a-z]+)?|\d+(?:\.\d+)?",
        text
    )

    result = []

    for token in tokens:

        if token in STOPWORDS:
            continue

        if len(token) <= 1 and not token.isdigit():
            continue

        # Basic plural normalization.
        if token.endswith("ies") and len(token) > 4:
            token = token[:-3] + "y"

        elif token.endswith("s") and not token.endswith("ss"):
            token = token[:-1]

        result.append(token)

    return set(result)


# ---------------------------------------------------------
# 2. ACTION IDENTIFICATION
# ---------------------------------------------------------

def identify_criterion_action(criterion):
    text = normalize(criterion)

    for pattern, action in ACTION_PATTERNS:
        if re.search(pattern, text):
            return action

    return None


def action_matches(task_text, required_action):
    """
    Check whether a task contains the required action
    or one of its recognized synonyms.
    """

    synonyms = ACTION_SYNONYMS.get(
        required_action,
        [required_action]
    )

    text = normalize(task_text)

    return any(
        re.search(
            r"\b" + re.escape(word) + r"\w*\b",
            text
        )
        for word in synonyms
    )


# ---------------------------------------------------------
# 3. TASK TEXT EXTRACTION
# ---------------------------------------------------------

def get_subtask_text(subtask):
    return " ".join([
        str(subtask.get("subtask_name", "")),
        str(subtask.get("task_name", "")),
        str(subtask.get("description", "")),
        " ".join(
            str(item)
            for item in subtask.get("acceptance_criteria", [])
            if isinstance(item, str)
        )
    ])


def get_task_content(subtask):
    return tokenize(get_subtask_text(subtask))


# ---------------------------------------------------------
# 4. COVERAGE ANALYSIS
# ---------------------------------------------------------

def analyze_criterion_coverage(criterion, subtask):
    """
    Compare an acceptance criterion with an existing subtask.

    This is a lexical/contextual baseline, not a trained
    semantic model. It checks action and meaningful content.
    """

    required_action = identify_criterion_action(criterion)

    criterion_terms = tokenize(criterion)
    task_text = get_subtask_text(subtask)
    task_terms = get_task_content(subtask)

    # Compare the target and details separately from the action.
    action_words = set(
        ACTION_SYNONYMS.get(
            required_action or "",
            []
        )
    )
    action_words = tokenize(" ".join(action_words))
    criterion_terms -= action_words
    task_terms -= action_words

    if not required_action:
        return {
            "coverage_status": "needs_review",
            "coverage_score": 0.0,
            "required_action": None,
            "matched_terms": [],
            "missing_terms": list(criterion_terms),
            "reason": "Required action could not be identified"
        }

    has_action = action_matches(
        task_text,
        required_action
    )

    matched_terms = sorted(
        criterion_terms.intersection(task_terms)
    )

    missing_terms = sorted(
        criterion_terms.difference(task_terms)
    )

    if criterion_terms:
        term_score = (
            len(matched_terms) / len(criterion_terms)
        )
    else:
        term_score = 0.0

    # Action is a necessary condition for a coverage match.
    if not has_action:
        return {
            "coverage_status": "not_covered",
            "coverage_score": 0.0,
            "required_action": required_action,
            "matched_terms": matched_terms,
            "missing_terms": missing_terms,
            "reason": "The existing subtask does not contain the required action"
        }

    # A task containing the action but none of the meaningful
    # criterion terms is not sufficient evidence of coverage.
    if not matched_terms:
        return {
            "coverage_status": "not_covered",
            "coverage_score": 0.0,
            "required_action": required_action,
            "matched_terms": [],
            "missing_terms": missing_terms,
            "reason": "The action matches, but the target or context does not"
        }

    if not missing_terms:
        status = "potentially_covered"
        reason = (
            "The action and extracted criterion terms match. "
            "Human confirmation is still required."
        )

    else:
        status = "partially_covered"
        reason = (
            "The action matches, but some criterion details "
            "are missing from the existing subtask."
        )

    return {
        "coverage_status": status,
        "coverage_score": round(
            (term_score * 0.7) + (0.3 if has_action else 0),
            2
        ),
        "required_action": required_action,
        "matched_terms": matched_terms,
        "missing_terms": missing_terms,
        "reason": reason
    }


# ---------------------------------------------------------
# 5. BEST MATCH SELECTION
# ---------------------------------------------------------

def find_best_matching_subtask(criterion, tasks):
    candidates = []

    for task in tasks:

        for subtask in task.get("subtasks", []):

            analysis = analyze_criterion_coverage(
                criterion,
                subtask
            )

            candidates.append({
                "subtask": subtask,
                "analysis": analysis
            })

    if not candidates:
        return None

    candidates.sort(
        key=lambda item: (
            item["analysis"]["coverage_score"],
            item["analysis"]["coverage_status"] == "potentially_covered"
        ),
        reverse=True
    )

    return candidates[0]


# ---------------------------------------------------------
# 6. RECOMMENDED MISSING WORK
# ---------------------------------------------------------

def create_missing_work_recommendation(
    requirement_id,
    criterion_id,
    criterion,
    analysis,
    recommendation_index,
    existing_subtask=None
):
    action = analysis.get("required_action") or "review"

    missing_terms = analysis.get("missing_terms", [])

    if missing_terms:
        missing_details = ", ".join(missing_terms)
    else:
        missing_details = "the required acceptance criterion"

    if existing_subtask:
        name = (
            f"Complete missing {action} details: "
            f"{missing_details}"
        )
    else:
        name = (
            f"Implement {action} requirement: "
            f"{missing_details}"
        )

    return {
        "suggested_subtask_id": (
            f"{requirement_id}-V13-S{recommendation_index:03d}"
        ),
        "criterion_id": criterion_id,
        "subtask_name": name,
        "description": (
            f"Review and implement the missing work needed "
            f"to satisfy this acceptance criterion: {criterion}"
        ),
        "required_action": action,
        "missing_details": missing_terms,
        "related_existing_subtask": (
            existing_subtask.get("subtask_id")
            if existing_subtask else None
        ),
        "acceptance_criteria": [criterion],
        "depends_on": [],
        "review_status": "suggested_not_approved"
    }


# ---------------------------------------------------------
# 7. MAIN V13 FUNCTION
# ---------------------------------------------------------

def analyze_acceptance_criteria_coverage(
    requirement_id,
    tasks,
    acceptance_criteria
):
    """
    Analyse every acceptance criterion against generated subtasks.

    Supports both string and dictionary criteria.
    Preserves original criterion IDs.

    Possible statuses:
        potentially_covered
        partially_covered
        not_covered
        needs_review

    No criterion is automatically declared fully covered.
    """

    covered = []
    partial = []
    missing = []
    needs_review = []
    recommendations = []

    normalized_criteria = normalize_acceptance_criteria(
        acceptance_criteria,
        requirement_id
    )

    for criterion_item in normalized_criteria:

        criterion_id = criterion_item["criterion_id"]
        criterion = criterion_item["description"]

        best_match = find_best_matching_subtask(
            criterion,
            tasks
        )

        if best_match is None:
            detected_action = identify_criterion_action(criterion)

            if detected_action is None:
                coverage_status = "needs_review"
                reason = (
                    "Could not identify the required action. "
                    "Human review is required."
                )
            else:
                coverage_status = "not_covered"
                reason = "No generated subtasks are available"

            analysis = {
                "coverage_status": coverage_status,
                "coverage_score": 0.0,
                "required_action": detected_action,
                "matched_terms": [],
                "missing_terms": sorted(tokenize(criterion)),
                "reason": reason
            }

            matched_subtask = None

        else:
            analysis = best_match["analysis"]
            matched_subtask = best_match["subtask"]

        result = {
            "criterion_id": criterion_id,
            "criterion": criterion,
            "coverage_status": analysis["coverage_status"],
            "coverage_score": analysis["coverage_score"],
            "required_action": analysis["required_action"],
            "matched_subtask_id": (
                matched_subtask.get("subtask_id")
                if matched_subtask else None
            ),
            "matched_subtask_name": (
                matched_subtask.get("subtask_name")
                if matched_subtask else None
            ),
            "matched_terms": analysis["matched_terms"],
            "missing_terms": analysis["missing_terms"],
            "reason": analysis["reason"],
            "human_review_required": True
        }

        status = analysis["coverage_status"]

        if status == "potentially_covered":
            covered.append(result)

        elif status == "partially_covered":
            partial.append(result)

            recommendations.append(
                create_missing_work_recommendation(
                    requirement_id,
                    criterion_id,
                    criterion,
                    analysis,
                    len(recommendations) + 1,
                    matched_subtask
                )
            )

        elif status == "not_covered":
            missing.append(result)

            recommendations.append(
                create_missing_work_recommendation(
                    requirement_id,
                    criterion_id,
                    criterion,
                    analysis,
                    len(recommendations) + 1
                )
            )

        else:
            needs_review.append(result)

    total = (
        len(covered)
        + len(partial)
        + len(missing)
        + len(needs_review)
    )

    return {
        "version": "V13",
        "requirement_id": requirement_id,
        "coverage_summary": {
            "total_criteria": total,
            "potentially_covered": len(covered),
            "partially_covered": len(partial),
            "not_covered": len(missing),
            "needs_human_review": len(needs_review),
            "additional_subtasks_recommended": len(recommendations)
        },
        "potentially_covered_criteria": covered,
        "partially_covered_criteria": partial,
        "not_covered_criteria": missing,
        "criteria_needing_review": needs_review,
        "recommended_subtasks": recommendations
    }
