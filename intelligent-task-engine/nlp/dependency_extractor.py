import networkx as nx
from itertools import combinations

from nlp.preprocessing import nlp


# Words that indicate an explicit task-order relationship
BEFORE_WORDS = {"before"}
AFTER_WORDS = {"after"}
THEN_WORDS = {"then", "afterwards", "subsequently"}


def get_task_id(task, index):
    """
    Get an existing task ID.
    Generate one if the task does not have an ID.
    """

    return (
        task.get("task_id")
        or task.get("id")
        or f"TASK-{index + 1:03d}"
    )


def get_action_position(sentence, action):
    """
    Find the position of an action in a sentence using spaCy lemmatization.
    """

    if not sentence or not action:
        return None

    doc = nlp(sentence)
    action = action.lower()

    for token in doc:
        if token.lemma_.lower() == action:
            return token.i

    return None


def find_dependency_relationship(task_a, task_b):
    """
    Find an explicit ordering relationship between two tasks.

    Examples:
    Validate A before storing B:
        A -> B

    Store B after validating A:
        A -> B

    Generate A and then display B:
        A -> B

    No explicit ordering expression:
        No dependency returned.
    """

    sentence_a = task_a.get("source_sentence", "")
    sentence_b = task_b.get("source_sentence", "")

    if not sentence_a or sentence_a != sentence_b:
        # A sentence beginning with "After" explicitly places the current
        # task after the preceding task in the requirement.
        if (
            sentence_a
            and sentence_b
            and sentence_b.lstrip().lower().startswith("after ")
        ):
            return {
                "predecessor": task_a["task_id"],
                "successor": task_b["task_id"],
                "dependency_type": "FS",
                "confidence": 0.95,
                "reason": "Explicit cross-sentence 'After' relationship"
            }

        return None

    action_a = task_a.get("source_action", "")
    action_b = task_b.get("source_action", "")

    position_a = get_action_position(sentence_a, action_a)
    position_b = get_action_position(sentence_b, action_b)

    if position_a is None or position_b is None:
        return None

    if position_a == position_b:
        return None

    doc = nlp(sentence_a)

    earlier_position = min(position_a, position_b)
    later_position = max(position_a, position_b)

    # Words between the two actions
    connector_words = {
        token.lemma_.lower()
        for token in doc
        if earlier_position < token.i < later_position
    }

    if not connector_words:
        return None

    # Default textual order
    if position_a < position_b:
        earlier_task = task_a
        later_task = task_b
    else:
        earlier_task = task_b
        later_task = task_a

    # "A before B" means A must finish before B starts.
    if "before" in connector_words:
        return {
            "predecessor": earlier_task["task_id"],
            "successor": later_task["task_id"],
            "dependency_type": "FS",
            "confidence": 0.95,
            "reason": "Explicit 'before' relationship"
        }

    # "A after B" means B must happen before A.
    if "after" in connector_words:
        return {
            "predecessor": later_task["task_id"],
            "successor": earlier_task["task_id"],
            "dependency_type": "FS",
            "confidence": 0.95,
            "reason": "Explicit 'after' relationship"
        }

    # "A then B" means A must happen before B.
    if connector_words.intersection(THEN_WORDS):
        return {
            "predecessor": earlier_task["task_id"],
            "successor": later_task["task_id"],
            "dependency_type": "FS",
            "confidence": 0.90,
            "reason": "Explicit sequential wording"
        }

    return None


def validate_dependency_graph(tasks, dependencies):
    """
    Validate dependency references and detect circular dependencies.
    """

    task_ids = {
        task["task_id"]
        for task in tasks
    }

    graph = nx.DiGraph()

    graph.add_nodes_from(task_ids)

    invalid_dependencies = []

    for dependency in dependencies:

        predecessor = dependency["predecessor"]
        successor = dependency["successor"]

        if (
            predecessor not in task_ids
            or successor not in task_ids
        ):
            invalid_dependencies.append({
                "dependency": dependency,
                "reason": "Invalid task reference"
            })
            continue

        if predecessor == successor:
            invalid_dependencies.append({
                "dependency": dependency,
                "reason": "A task cannot depend on itself"
            })
            continue

        graph.add_edge(predecessor, successor)

    circular_dependencies = []

    if not nx.is_directed_acyclic_graph(graph):
        try:
            cycle = nx.find_cycle(graph)

            circular_dependencies.append({
                "cycle": [
                    f"{source} -> {target}"
                    for source, target in cycle
                ]
            })

        except nx.NetworkXNoCycle:
            pass

    graph_is_dag = nx.is_directed_acyclic_graph(graph)

    return {
        "graph": graph,
        "is_graph_dag": graph_is_dag,
        "is_valid_dag": (
            graph_is_dag and len(invalid_dependencies) == 0
        ),
        "invalid_dependencies": invalid_dependencies,
        "circular_dependencies": circular_dependencies
    }


def extract_dependencies(tasks):
    """
    Main function:
    1. Assign task IDs.
    2. Extract explicit dependencies.
    3. Validate dependencies using NetworkX.
    4. Identify tasks without detected dependencies.
    """

    prepared_tasks = []

    for index, task in enumerate(tasks):

        prepared_task = task.copy()

        prepared_task["task_id"] = get_task_id(
            task,
            index
        )

        prepared_tasks.append(prepared_task)

    dependencies = []

    # Preserve explicit sequential dependencies assigned by decomposition.
    for task in prepared_tasks:
        for predecessor in task.get("depends_on", []):
            dependencies.append({
                "predecessor": predecessor,
                "successor": task["task_id"],
                "dependency_type": "FS",
                "confidence": 1.0,
                "reason": "Explicit subtask sequence"
            })

    # Compare pairs of generated tasks
    for task_a, task_b in combinations(prepared_tasks, 2):

        relationship = find_dependency_relationship(
            task_a,
            task_b
        )

        if relationship:

            # Avoid duplicate dependencies
            duplicate = any(
                existing["predecessor"] == relationship["predecessor"]
                and existing["successor"] == relationship["successor"]
                for existing in dependencies
            )

            if not duplicate:
                dependencies.append(relationship)

    validation = validate_dependency_graph(
        prepared_tasks,
        dependencies
    )

    graph = validation["graph"]

    tasks_without_detected_dependencies = [
        task["task_id"]
        for task in prepared_tasks
        if graph.degree(task["task_id"]) == 0
    ]

    # Topological order is available only when the graph is valid.
    execution_order = []

    if validation["is_valid_dag"]:
        execution_order = list(
            nx.topological_sort(graph)
        )

    return {
        "tasks": prepared_tasks,
        "dependencies": dependencies,
        "tasks_without_detected_dependencies":
            tasks_without_detected_dependencies,
        "execution_order": execution_order,
        "validation": {
            "is_graph_dag": validation["is_graph_dag"],
            "is_valid_dag": validation["is_valid_dag"],
            "invalid_dependencies":
                validation["invalid_dependencies"],
            "circular_dependencies":
                validation["circular_dependencies"]
        }
    }