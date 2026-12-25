
import re
from nlp.acceptance_criteria_normalizer import normalize_acceptance_criteria


ACTION_SYNONYMS = {
    "create": ["create", "register", "add", "build"],
    "upload": ["upload", "attach", "submit", "import"],
    "validate": ["validate", "check", "verify", "confirm"],
    "display": ["display", "show", "view", "present"],
    "store": ["store", "save", "persist", "record"],
    "generate": ["generate", "produce", "create", "prepare"],
    "send": ["send", "deliver", "dispatch"],
    "update": ["update", "edit", "modify", "change"],
    "delete": ["delete", "remove", "erase"],
    "process": ["process", "execute", "handle"],
    "assign": ["assign", "allocate", "set"],
    "approve": ["approve", "accept", "authorize"],
    "reject": ["reject", "decline", "deny"]
}


CONTEXT_KEYWORDS = {
    "image": ["image", "picture", "photo", "profile picture"],
    "account": ["account", "user", "employee", "profile"],
    "report": ["report", "sales report", "results", "analytics"],
    "payment": ["payment", "transaction", "billing", "invoice"],
    "email": ["email", "notification", "message"],
    "document": ["document", "file", "attachment"],
    "role": ["role", "permission", "access"],
    "leave": ["leave", "absence", "vacation"]
}


def tokenize(text):
    return set(re.findall(r"[a-z]+", str(text).lower()))


def find_action_matches(task_action, criterion):
    criterion_words = tokenize(criterion)

    synonyms = ACTION_SYNONYMS.get(
        task_action,
        [task_action]
    )

    return [
        word for word in synonyms
        if word in criterion_words
    ]


def find_context_matches(objects, criterion):
    criterion_lower = criterion.lower()
    object_text = " ".join(objects).lower()

    matched = []

    for context, keywords in CONTEXT_KEYWORDS.items():
        task_has_context = any(
            keyword in object_text
            for keyword in keywords
        )

        criterion_has_context = any(
            keyword in criterion_lower
            for keyword in keywords
        )

        if task_has_context and criterion_has_context:
            matched.append(context)

    return matched


def map_acceptance_criteria(
    requirement_id,
    tasks,
    acceptance_criteria
):
    mappings = []
    unmatched = []

    normalized_criteria = normalize_acceptance_criteria(
        acceptance_criteria,
        requirement_id
    )

    for criterion_item in normalized_criteria:

        criterion_id = criterion_item["criterion_id"]
        criterion = criterion_item["description"]

        best_task = None
        best_score = 0
        best_method = None

        for task in tasks:
            action = str(
                task.get("source_action", "")
            ).lower()

            objects = task.get("objects", [])

            if isinstance(objects, str):
                objects = [objects]

            action_matches = find_action_matches(
                action,
                criterion
            )

            context_matches = find_context_matches(
                objects,
                criterion
            )

            criterion_words = tokenize(criterion)

            object_words = tokenize(
                " ".join(str(obj) for obj in objects)
            )

            object_overlap = criterion_words.intersection(
                object_words
            )

            score = (
                len(action_matches) * 2
                + len(context_matches) * 3
                + len(object_overlap)
            )

            if score > best_score:
                best_score = score
                best_task = task

                if action_matches and context_matches:
                    best_method = "action_and_context"
                elif action_matches:
                    best_method = "action_synonym"
                elif context_matches:
                    best_method = "context_match"
                else:
                    best_method = "object_overlap"

        if best_task is not None and best_score >= 2:
            mappings.append({
                "criterion_id": criterion_id,
                "criterion": criterion,
                "mapped_task_id": best_task["task_id"],
                "mapped_task_name": best_task["task_name"],
                "mapping_score": best_score,
                "mapping_method": best_method,
                "review_status": "suggested"
            })
        else:
            unmatched.append({
                "criterion_id": criterion_id,
                "criterion": criterion,
                "review_status": "unmatched",
                "reason": "No sufficiently relevant task was identified"
            })

    return {
        "mappings": mappings,
        "unmatched_acceptance_criteria": unmatched,
        "total_criteria": len(mappings) + len(unmatched),
        "mapped_count": len(mappings),
        "unmatched_count": len(unmatched)
    }
