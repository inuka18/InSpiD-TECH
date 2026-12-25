
import re
import networkx as nx


# =========================================================
# V14: DEPENDENCY INTELLIGENCE
# =========================================================

ACTION_SYNONYMS = {
    "upload": ["upload", "uploaded", "import"],
    "validate": ["validate", "verify", "check"],
    "display": ["display", "show", "present", "render"],
    "generate": ["generate", "create", "produce"],
    "send": ["send", "deliver", "dispatch"],
    "assign": ["assign", "allocate"],
    "store": ["store", "save", "persist"],
    "retrieve": ["retrieve", "fetch", "load"],
    "create": ["create", "register"],
    "update": ["update", "modify", "edit"],
    "delete": ["delete", "remove"],
    "download": ["download", "export"]
}

# Conservative dependency rules.
# Confidence values are heuristic scores, not probabilities.

DEPENDENCY_RULES = {
    ("upload", "validate"): {
        "confidence": 0.90,
        "reason": "The uploaded item should exist before its contents are validated."
    },
    ("generate", "display"): {
        "confidence": 0.90,
        "reason": "The generated output should exist before it is displayed."
    },
    ("create", "assign"): {
        "confidence": 0.88,
        "reason": "The entity should exist before a role or responsibility is assigned."
    },
    ("send", "verify"): {
        "confidence": 0.95,
        "reason": "The verification message should be sent before its link is used."
    },
    ("store", "retrieve"): {
        "confidence": 0.88,
        "reason": "Information should be stored before it is retrieved."
    },
    ("upload", "display"): {
        "confidence": 0.84,
        "reason": "The uploaded item should exist before it is displayed."
    },
    ("upload", "download"): {
        "confidence": 0.88,
        "reason": "The item should be uploaded before it can be downloaded."
    },
    ("create", "update"): {
        "confidence": 0.84,
        "reason": "The entity should exist before its information is updated."
    }
}

INDEPENDENT_OR_ALTERNATIVE = {
    ("approve", "reject"),
    ("reject", "approve"),
    ("upload", "update"),
    ("update", "upload")
}

STOP_WORDS = {
    "the", "a", "an", "to", "of", "and", "or",
    "for", "in", "on", "with", "their", "its",
    "system", "functionality", "implement",
    "develop", "task", "subtask", "shall", "must"
}


# ---------------------------------------------------------
# TEXT HELPERS
# ---------------------------------------------------------

def normalize(text):
    text = str(text or "").lower()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def get_item_id(item):
    return (
        item.get("task_id")
        or item.get("suggested_subtask_id")
        or item.get("subtask_id")
    )


def get_item_text(item):
    fields = [
        item.get("task_name", ""),
        item.get("task_description", ""),
        item.get("description", ""),
        item.get("suggested_subtask_name", ""),
        item.get("suggested_subtask", ""),
        item.get("source_sentence", ""),
        item.get("acceptance_criterion", ""),
        item.get("criterion", "")
    ]

    return normalize(" ".join(str(x) for x in fields if x))


def get_action(item):
    action = (
        item.get("source_action")
        or item.get("required_action")
        or item.get("action")
    )

    if action:
        action = normalize(action).split()
        if action:
            return action[0]

    text = get_item_text(item)

    for action_name, synonyms in ACTION_SYNONYMS.items():
        if any(
            re.search(r"\b" + re.escape(word) + r"\b", text)
            for word in synonyms
        ):
            return action_name

    return None


def get_content_terms(item):
    text = get_item_text(item)

    words = set(text.split())

    for action, synonyms in ACTION_SYNONYMS.items():
        words -= set(synonyms)

    words -= STOP_WORDS

    return words


def calculate_object_overlap(item_a, item_b):
    terms_a = get_content_terms(item_a)
    terms_b = get_content_terms(item_b)

    if not terms_a or not terms_b:
        return 0.0, []

    shared = terms_a.intersection(terms_b)

    score = len(shared) / min(len(terms_a), len(terms_b))

    return score, sorted(shared)


# ---------------------------------------------------------
# EXPLICIT TEMPORAL RELATIONSHIPS
# ---------------------------------------------------------

def detect_explicit_order(item_a, item_b):
    """
    Detect whether item_a should happen before item_b.

    The relationship must be expressed in the task text.
    """

    text_a = get_item_text(item_a)
    text_b = get_item_text(item_b)

    combined = text_a + " " + text_b

    # Explicit sequence wording in the successor.
    after_patterns = [
        r"\bafter\b",
        r"\bonce\b",
        r"\bfollowing\b",
        r"\bon completion of\b"
    ]

    if any(re.search(p, text_b) for p in after_patterns):
        return {
            "confidence": 0.95,
            "reason": "Explicit temporal wording in the successor task."
        }

    # Explicit prerequisite wording in the predecessor.
    before_patterns = [
        r"\bbefore\b",
        r"\bprior to\b"
    ]

    if any(re.search(p, text_a) for p in before_patterns):
        return {
            "confidence": 0.95,
            "reason": "Explicit prerequisite wording in the predecessor task."
        }

    return None


def contains_conditional_language(item):
    text = get_item_text(item)

    patterns = [
        r"\bif\b",
        r"\bwhen\b",
        r"\bunless\b",
        r"\bonly if\b",
        r"\bprovided that\b"
    ]

    return any(re.search(p, text) for p in patterns)


# ---------------------------------------------------------
# PARENT LINKING
# ---------------------------------------------------------

def resolve_parent_task(recommendation, parent_tasks):
    """
    Resolve the parent task for a V13 recommendation.

    Prefer explicit IDs. If no ID exists, use a unique
    requirement-level match. Never guess between multiple parents.
    """

    explicit_parent = (
        recommendation.get("parent_task_id")
        or recommendation.get("related_task_id")
        or recommendation.get("source_task_id")
    )

    parent_ids = {
        task.get("task_id")
        for task in parent_tasks
    }

    if explicit_parent in parent_ids:
        return explicit_parent

    requirement_id = recommendation.get("requirement_id")

    matching = [
        task for task in parent_tasks
        if requirement_id
        and task.get("requirement_id") == requirement_id
    ]

    if len(matching) == 1:
        return matching[0]["task_id"]

    return None


# ---------------------------------------------------------
# CANDIDATE INFERENCE
# ---------------------------------------------------------

def infer_dependency(item_a, item_b):
    """
    Infer item_a -> item_b.

    Requires a recognized action relationship and
    sufficiently similar business-object content.
    """

    action_a = get_action(item_a)
    action_b = get_action(item_b)

    if not action_a or not action_b:
        return None

    if (action_a, action_b) in INDEPENDENT_OR_ALTERNATIVE:
        return None

    rule = DEPENDENCY_RULES.get((action_a, action_b))

    explicit = detect_explicit_order(item_a, item_b)

    if not rule and not explicit:
        return None

    overlap, shared_terms = calculate_object_overlap(
        item_a,
        item_b
    )

    # Explicit wording can support a dependency without
    # identical task descriptions, but it still needs review
    # if there is no recognizable shared object.
    if overlap < 0.25 and not explicit:
        return None

    if overlap < 0.25 and explicit:
        confidence = 0.75
        reason = explicit["reason"] + (
            " Shared-object evidence is weak."
        )
        review_required = True

    elif explicit:
        confidence = explicit["confidence"]
        reason = explicit["reason"]
        review_required = False

    else:
        confidence = rule["confidence"]
        reason = rule["reason"]
        review_required = False

    if (
        contains_conditional_language(item_a)
        or contains_conditional_language(item_b)
    ):
        review_required = True

    return {
        "predecessor": get_item_id(item_a),
        "successor": get_item_id(item_b),
        "dependency_type": "FS",
        "confidence": confidence,
        "reason": reason,
        "matched_actions": [action_a, action_b],
        "shared_object_terms": shared_terms,
        "inference_method": (
            "explicit_temporal_rule"
            if explicit
            else "action_and_object_rule"
        ),
        "status": (
            "requires_review"
            if review_required
            else "suggested"
        )
    }


# ---------------------------------------------------------
# GRAPH VALIDATION
# ---------------------------------------------------------

def validate_graph(tasks, dependencies):
    graph = nx.DiGraph()

    task_ids = {
        get_item_id(task)
        for task in tasks
        if get_item_id(task)
    }

    graph.add_nodes_from(task_ids)

    invalid = []
    duplicates = []
    accepted_edges = set()

    for dependency in dependencies:

        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if (
            predecessor not in task_ids
            or successor not in task_ids
        ):
            invalid.append({
                "dependency": dependency,
                "reason": "Invalid task reference"
            })
            continue

        if predecessor == successor:
            invalid.append({
                "dependency": dependency,
                "reason": "Self dependency is not allowed"
            })
            continue

        pair = (predecessor, successor)

        if pair in accepted_edges:
            duplicates.append({
                "dependency": dependency,
                "reason": "Duplicate dependency"
            })
            continue

        accepted_edges.add(pair)
        graph.add_edge(predecessor, successor)

    cycles = list(nx.simple_cycles(graph))

    return {
        "graph": graph,
        "is_valid_dag": (
            nx.is_directed_acyclic_graph(graph)
            and not invalid
        ),
        "invalid_dependencies": invalid,
        "duplicate_dependencies": duplicates,
        "circular_dependencies": cycles
    }


# ---------------------------------------------------------
# MAIN V14 FUNCTION
# ---------------------------------------------------------

def analyze_v14_dependencies(
    parent_tasks,
    existing_subtasks,
    recommended_subtasks,
    existing_dependencies=None,
    min_confidence=0.80
):
    """
    V14 dependency intelligence.

    Inputs:
      parent_tasks:
          V10 generated parent tasks.

      existing_subtasks:
          Existing V6 subtasks.

      recommended_subtasks:
          V13 recommended missing subtasks.

      existing_dependencies:
          Existing V6 and V7 dependency records.

    Existing dependencies are preserved.
    """

    existing_dependencies = list(existing_dependencies or [])

    parent_tasks = list(parent_tasks or [])
    existing_subtasks = list(existing_subtasks or [])
    recommended_subtasks = list(recommended_subtasks or [])

    work_items = list(existing_subtasks)

    linked_recommendations = []
    unlinked_recommendations = []
    recommendations_requiring_review = []

    # Attach recommendations to their parent IDs.
    for recommendation in recommended_subtasks:

        recommendation = dict(recommendation)

        recommendation_id = get_item_id(recommendation)

        # A recommendation without an ID cannot be safely tracked.
        if not recommendation_id:
            recommendations_requiring_review.append({
                "recommendation": recommendation,
                "reason": "Recommendation has no stable ID.",
                "review_type": "missing_recommendation_id"
            })
            continue

        parent_id = resolve_parent_task(
            recommendation,
            parent_tasks
        )

        # Parent cannot be identified safely.
        if not parent_id:
            recommendations_requiring_review.append({
                "recommendation": recommendation,
                "reason": (
                    "Could not safely identify the parent task. "
                    "Human review required."
                ),
                "review_type": "missing_parent"
            })
            continue

        recommendation["parent_task_id"] = parent_id

        linked_recommendations.append(recommendation)
        work_items.append(recommendation)

    # Check duplicate IDs.
    all_ids = [get_item_id(item) for item in work_items]

    duplicate_ids = sorted({
        item_id
        for item_id in all_ids
        if all_ids.count(item_id) > 1
    })

    if duplicate_ids:
        raise ValueError(
            f"Duplicate work item IDs: {duplicate_ids}"
        )

    # Infer new dependencies.
    inferred = []
    review_required = []

    existing_pairs = {
        (
            d.get("predecessor"),
            d.get("successor")
        )
        for d in existing_dependencies
    }

    for item_a in work_items:
        for item_b in work_items:

            if get_item_id(item_a) == get_item_id(item_b):
                continue

            candidate = infer_dependency(item_a, item_b)

            if not candidate:
                continue

            pair = (
                candidate["predecessor"],
                candidate["successor"]
            )

            reverse_pair = (pair[1], pair[0])

            if pair in existing_pairs or reverse_pair in existing_pairs:
                continue

            if candidate["status"] == "requires_review":
                review_required.append(candidate)
                continue

            if candidate["confidence"] < min_confidence:
                candidate["status"] = "requires_review"
                review_required.append(candidate)
                continue

            inferred.append(candidate)

    # Preserve existing edges and validate their references.
    combined = existing_dependencies + inferred

    validation = validate_graph(
        work_items,
        combined
    )

    if not validation["is_valid_dag"]:

        # Existing dependencies must be valid before
        # safely accepting any newly inferred dependencies.
        existing_validation = validate_graph(
            work_items,
            existing_dependencies
        )

        if not existing_validation["is_valid_dag"]:
            raise ValueError(
                "Existing dependencies contain invalid references "
                "or cycles. Resolve them before running V14."
            )

        accepted = list(existing_dependencies)

        for candidate in inferred:

            test_graph = accepted + [candidate]

            test_validation = validate_graph(
                work_items,
                test_graph
            )

            if test_validation["is_valid_dag"]:
                accepted.append(candidate)
            else:
                candidate["status"] = "requires_review"
                candidate["review_reason"] = (
                    "This dependency would introduce a cycle."
                )
                review_required.append(candidate)

        combined = accepted

        validation = validate_graph(
            work_items,
            combined
        )

    # Identify dependency-independent candidates.
    # This does NOT confirm resource availability.
    graph = validation["graph"]

    independent_pairs = []

    ids = list(graph.nodes)

    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):

            a = ids[i]
            b = ids[j]

            if (
                not nx.has_path(graph, a, b)
                and not nx.has_path(graph, b, a)
            ):
                independent_pairs.append([a, b])

    return {
        "version": "V14",
        "success": validation["is_valid_dag"],
        "work_items": work_items,
        "linked_recommendations": linked_recommendations,
        "unlinked_recommendations": unlinked_recommendations,
        "recommendations_requiring_review": recommendations_requiring_review,
        "existing_dependencies": existing_dependencies,
        "inferred_dependencies": [
            d for d in combined
            if d not in existing_dependencies
        ],
        "review_required": review_required,
        "all_dependencies": combined,
        "independent_pairs": independent_pairs,
        "validation": {
            "is_valid_dag": validation["is_valid_dag"],
            "invalid_dependencies": validation["invalid_dependencies"],
            "duplicate_dependencies": validation["duplicate_dependencies"],
            "circular_dependencies": validation["circular_dependencies"]
        },
        "automation_note": (
            "Suggested dependencies require review before "
            "being treated as approved project constraints. "
            "Independent pairs are not proof of resource-feasible "
            "parallel execution."
        )
    }
