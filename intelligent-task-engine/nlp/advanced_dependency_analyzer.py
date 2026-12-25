
import re
import networkx as nx


# ---------------------------------------------------------
# VERSION 7: ADVANCED DEPENDENCY INTELLIGENCE
# ---------------------------------------------------------

# Business objects that can indicate a dependency.
CONTEXT_KEYWORDS = {
    "account": {
        "account", "accounts", "user", "users",
        "employee", "employees", "customer", "customers"
    },
    "role": {
        "role", "roles", "permission", "permissions",
        "access"
    },
    "report": {
        "report", "reports", "result", "results",
        "dashboard", "chart"
    },
    "document": {
        "document", "documents", "file", "files",
        "pdf", "attachment", "attachments"
    },
    "image": {
        "image", "images", "picture", "pictures",
        "photo", "photos", "avatar"
    },
    "email": {
        "email", "emails", "verification", "notification"
    }
}


# Rules for dependencies that are reasonably predictable.
# These rules are deliberately conservative.
DEPENDENCY_RULES = {
    ("create", "assign"): {
        "contexts": {"account", "role"},
        "confidence": 0.88,
        "reason": (
            "An account or related entity should exist "
            "before a role can be assigned."
        )
    },

    ("generate", "display"): {
        "contexts": {"report"},
        "confidence": 0.88,
        "reason": (
            "A report or its results should be generated "
            "before they are displayed."
        )
    },

    ("create", "update"): {
        "contexts": {"account"},
        "confidence": 0.84,
        "reason": (
            "The account should exist before its details "
            "can be updated."
        )
    },

    ("upload", "display"): {
        "contexts": {"image", "document"},
        "confidence": 0.84,
        "reason": (
            "The uploaded file should exist before it "
            "can be displayed."
        )
    },

    ("upload", "download"): {
        "contexts": {"document"},
        "confidence": 0.88,
        "reason": (
            "A document should be uploaded before it "
            "can be downloaded."
        )
    },

    ("store", "retrieve"): {
        "contexts": {"account", "document", "report"},
        "confidence": 0.88,
        "reason": (
            "Information should be stored before it "
            "can be retrieved."
        )
    }
}


# These pairs are alternatives or potentially independent.
# Do not automatically create dependencies for them.
INDEPENDENT_OR_ALTERNATIVE_PAIRS = {
    ("approve", "reject"),
    ("reject", "approve"),
    ("upload", "update"),
    ("update", "upload")
}


STOP_WORDS = {
    "the", "a", "an", "to", "of", "and", "or",
    "for", "in", "on", "with", "their", "its",
    "can", "shall", "must", "system", "administrator",
    "admin", "functionality", "implement", "develop"
}


def normalize_text(text):
    """Normalize text for keyword comparison."""

    text = (text or "").lower()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def get_task_text(task):
    """Combine relevant task information."""

    return normalize_text(
        " ".join([
            task.get("task_name", ""),
            task.get("description", ""),
            task.get("source_sentence", "")
        ])
    )


def get_contexts(task):
    """Identify business-object contexts in a task."""

    text = get_task_text(task)
    words = set(text.split())

    contexts = set()

    for context, keywords in CONTEXT_KEYWORDS.items():
        if words.intersection(keywords):
            contexts.add(context)

    return contexts


def get_action(task):
    return (task.get("source_action") or "").lower().strip()


def is_conditional(task_a, task_b):
    """
    Identify conditional wording.

    Conditional dependencies require human review because
    the condition may not always be satisfied.
    """

    combined = (
        get_task_text(task_a) + " " +
        get_task_text(task_b)
    )

    conditional_patterns = [
        r"\bif\b",
        r"\bwhen\b",
        r"\bunless\b",
        r"\bonly if\b",
        r"\bprovided that\b"
    ]

    return any(
        re.search(pattern, combined)
        for pattern in conditional_patterns
    )


def get_existing_pairs(dependencies):
    return {
        (
            dependency.get("predecessor"),
            dependency.get("successor")
        )
        for dependency in dependencies
    }


def infer_pair_dependency(task_a, task_b):
    """
    Infer whether task_a should happen before task_b.

    Returns a candidate dependency or None.
    """

    action_a = get_action(task_a)
    action_b = get_action(task_b)

    pair = (action_a, action_b)

    if pair in INDEPENDENT_OR_ALTERNATIVE_PAIRS:
        return None

    rule = DEPENDENCY_RULES.get(pair)

    if not rule:
        return None

    shared_contexts = (
        get_contexts(task_a) &
        get_contexts(task_b)
    )

    matching_contexts = (
        shared_contexts & rule["contexts"]
    )

    if not matching_contexts:
        return None

    return {
        "predecessor": task_a["task_id"],
        "successor": task_b["task_id"],
        "dependency_type": "FS",
        "confidence": rule["confidence"],
        "reason": rule["reason"],
        "inference_method": "implicit_action_and_context",
        "matched_contexts": sorted(matching_contexts)
    }


def detect_conditional_dependencies(tasks):
    """
    Flag potentially conditional task relationships.

    These are not automatically added to the execution graph.
    """

    results = []

    for task in tasks:
        text = get_task_text(task)

        if re.search(
            r"\b(if|when|unless|only if|provided that)\b",
            text
        ):
            results.append({
                "task_id": task["task_id"],
                "reason": "Conditional wording detected",
                "review_required": True,
                "condition_text": text
            })

    return results


def validate_dependency_graph(tasks, dependencies):
    """Validate dependency references and circular relationships."""

    graph = nx.DiGraph()

    task_ids = {
        task["task_id"]
        for task in tasks
    }

    graph.add_nodes_from(task_ids)

    invalid_dependencies = []

    for dependency in dependencies:

        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if (
            predecessor not in task_ids
            or successor not in task_ids
            or predecessor == successor
        ):
            invalid_dependencies.append({
                "dependency": dependency,
                "reason": "Invalid task reference"
            })
            continue

        graph.add_edge(predecessor, successor)

    is_dag = nx.is_directed_acyclic_graph(graph)

    cycles = []

    if not is_dag:
        cycles = [
            cycle
            for cycle in nx.simple_cycles(graph)
        ]

    return {
        "graph": graph,
        "is_valid_dag": is_dag and not invalid_dependencies,
        "invalid_dependencies": invalid_dependencies,
        "circular_dependencies": cycles
    }


def analyze_advanced_dependencies(
    tasks,
    existing_dependencies=None,
    min_confidence=0.80
):
    """
    Main Version 7 function.

    Existing explicit dependencies are preserved.
    High-confidence inferred dependencies are added.
    Conditional wording is flagged for review.
    """

    existing_dependencies = existing_dependencies or []

    inferred_dependencies = []
    review_required = []

    existing_pairs = get_existing_pairs(
        existing_dependencies
    )

    for task_a in tasks:
        for task_b in tasks:

            if task_a["task_id"] == task_b["task_id"]:
                continue

            candidate = infer_pair_dependency(
                task_a,
                task_b
            )

            if not candidate:
                continue

            pair = (
                candidate["predecessor"],
                candidate["successor"]
            )

            reverse_pair = (
                candidate["successor"],
                candidate["predecessor"]
            )

            if pair in existing_pairs or reverse_pair in existing_pairs:
                continue

            if pair in {
                (
                    item["predecessor"],
                    item["successor"]
                )
                for item in inferred_dependencies
            }:
                continue

            if is_conditional(task_a, task_b):
                review_required.append({
                    **candidate,
                    "review_required": True,
                    "review_reason": (
                        "Conditional wording may affect "
                        "whether this dependency applies."
                    )
                })
                continue

            if candidate["confidence"] >= min_confidence:
                inferred_dependencies.append(candidate)
            else:
                review_required.append({
                    **candidate,
                    "review_required": True,
                    "review_reason": "Confidence below threshold"
                })

    combined_dependencies = (
        existing_dependencies + inferred_dependencies
    )

    validation = validate_dependency_graph(
        tasks,
        combined_dependencies
    )

    # Do not accept inferred edges that introduce a cycle.
    accepted_dependencies = []

    if validation["is_valid_dag"]:
        accepted_dependencies = inferred_dependencies

    else:
        safe_dependencies = list(existing_dependencies)
        existing_validation = validate_dependency_graph(
            tasks,
            existing_dependencies
        )

        if not existing_validation["is_valid_dag"]:
            raise ValueError(
                "Existing dependency graph is invalid. "
                "Resolve existing graph errors first."
            )

        for candidate in inferred_dependencies:
            test_dependencies = safe_dependencies + [candidate]

            test_validation = validate_dependency_graph(
                tasks,
                test_dependencies
            )

            if test_validation["is_valid_dag"]:
                safe_dependencies.append(candidate)
                accepted_dependencies.append(candidate)
            else:
                review_required.append({
                    **candidate,
                    "review_required": True,
                    "review_reason": (
                        "Candidate would introduce a circular "
                        "dependency."
                    )
                })

        combined_dependencies = safe_dependencies
        validation = validate_dependency_graph(
            tasks,
            combined_dependencies
        )

    return {
        "success": validation["is_valid_dag"],
        "existing_dependencies": existing_dependencies,
        "inferred_dependencies": accepted_dependencies,
        "review_required": review_required,
        "conditional_candidates": detect_conditional_dependencies(
            tasks
        ),
        "all_dependencies": combined_dependencies,
        "validation": {
            "is_valid_dag": validation["is_valid_dag"],
            "invalid_dependencies": validation[
                "invalid_dependencies"
            ],
            "circular_dependencies": validation[
                "circular_dependencies"
            ]
        }
    }
