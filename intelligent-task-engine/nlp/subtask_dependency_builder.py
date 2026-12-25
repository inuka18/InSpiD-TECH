
import networkx as nx


# Dependency rules use 1-based subtask positions.
# Example: (2, 3) means Subtask 2 must finish before Subtask 3 starts.

DEPENDENCY_RULES = {
    ("upload", "image"): [
        (2, 3),
        (3, 4),
        (4, 5),
        (1, 5),
        (5, 6),
    ],

    ("upload", "document"): [
        (2, 3),
        (3, 4),
        (4, 5),
        (1, 5),
        (5, 6),
    ],

    # UI design and API implementation can start independently when they use
    # a stable requirement/API contract; the final test waits on both paths.
    ("create", "account"): [
        (2, 3),
        (3, 4),
        (4, 5),
        (5, 6),
        (1, 6),
    ],

    ("update", "personal_information"): [
        (2, 3),
        (3, 4),
        (4, 5),
        (1, 5),
        (5, 6),
    ],

    ("send", "email"): [
        (1, 2),
        (2, 3),
        (3, 4),
    ],

    ("generate", "report"): [
        (1, 2),
        (2, 3),
        (3, 5),
        (4, 5),
        (5, 6),
    ],

    ("assign", "role"): [
        (1, 2),
        (2, 3),
        (3, 4),
        (4, 5),
    ],
}


def get_dependency_rules(subtasks):
    """
    Select dependency rules using the action and context
    of the parent subtasks.
    """

    if not subtasks:
        return []

    action = subtasks[0].get("source_action", "")
    context = subtasks[0].get("identified_context", "general")

    rules = DEPENDENCY_RULES.get((action, context))

    if rules is not None:
        return rules

    # General fallback:
    # Keep the generated subtask order as a sequence.
    return [
        (i, i + 1)
        for i in range(1, len(subtasks))
    ]


def build_dependencies_for_parent(subtasks):
    """
    Generate dependencies between subtasks belonging
    to the same parent task.
    """

    dependencies = []

    if not subtasks:
        return dependencies

    rules = get_dependency_rules(subtasks)

    for predecessor_index, successor_index in rules:

        # Convert 1-based positions to Python indexes.
        predecessor_index -= 1
        successor_index -= 1

        if (
            predecessor_index < 0
            or successor_index < 0
            or predecessor_index >= len(subtasks)
            or successor_index >= len(subtasks)
        ):
            continue

        predecessor = subtasks[predecessor_index]
        successor = subtasks[successor_index]

        dependencies.append({
            "predecessor": predecessor["task_id"],
            "successor": successor["task_id"],
            "dependency_type": "FS",
            "confidence": 0.90,
            "reason": "Dependency generated using context-aware subtask rules",
            "parent_task_id": predecessor.get("parent_task_id"),
            "requirement_id": predecessor.get("requirement_id")
        })

    return dependencies


def validate_subtask_dependencies(subtasks, dependencies):
    """
    Validate the dependency graph.
    Detect invalid task references, self-dependencies,
    and circular dependencies.
    """

    graph = nx.DiGraph()

    task_ids = {
        task["task_id"]
        for task in subtasks
    }

    graph.add_nodes_from(task_ids)

    invalid_dependencies = []

    for dependency in dependencies:

        predecessor = dependency["predecessor"]
        successor = dependency["successor"]

        if predecessor not in task_ids or successor not in task_ids:
            invalid_dependencies.append({
                **dependency,
                "error": "Invalid task reference"
            })
            continue

        if predecessor == successor:
            invalid_dependencies.append({
                **dependency,
                "error": "Self dependency is not allowed"
            })
            continue

        graph.add_edge(predecessor, successor)

    is_dag = nx.is_directed_acyclic_graph(graph)

    cycles = []

    if not is_dag:
        cycles = list(nx.simple_cycles(graph))

    return {
        "graph": graph,
        "is_graph_dag": is_dag,
        "is_valid_dag": is_dag and len(invalid_dependencies) == 0,
        "invalid_dependencies": invalid_dependencies,
        "circular_dependencies": cycles
    }


def identify_parallel_candidates(subtasks, dependencies):
    """
    Identify subtasks at the same topological level.

    These are dependency-independent candidates.
    Actual parallel execution also depends on resource availability.
    """

    graph = nx.DiGraph()

    task_ids = [
        task["task_id"]
        for task in subtasks
    ]

    graph.add_nodes_from(task_ids)

    for dependency in dependencies:
        graph.add_edge(
            dependency["predecessor"],
            dependency["successor"]
        )

    if not nx.is_directed_acyclic_graph(graph):
        return []

    parallel_groups = []

    for generation in nx.topological_generations(graph):
        group = list(generation)

        if len(group) > 1:
            parallel_groups.append(group)

    return parallel_groups


def build_subtask_dependency_result(subtasks):
    """
    Main function:
    1. Group subtasks by parent task.
    2. Generate dependencies within each parent.
    3. Validate the dependency graph.
    4. Identify parallel candidates.
    """

    parent_groups = {}

    for subtask in subtasks:
        parent_id = subtask.get("parent_task_id")

        parent_groups.setdefault(parent_id, []).append(subtask)

    all_dependencies = []
    parent_results = []

    for parent_id, parent_subtasks in parent_groups.items():

        dependencies = build_dependencies_for_parent(
            parent_subtasks
        )

        validation = validate_subtask_dependencies(
            parent_subtasks,
            dependencies
        )

        parallel_candidates = identify_parallel_candidates(
            parent_subtasks,
            dependencies
        )

        all_dependencies.extend(dependencies)

        parent_results.append({
            "parent_task_id": parent_id,
            "requirement_id": parent_subtasks[0].get("requirement_id"),
            "dependencies": dependencies,
            "is_valid_dag": validation["is_valid_dag"],
            "invalid_dependencies": validation["invalid_dependencies"],
            "circular_dependencies": validation["circular_dependencies"],
            "parallel_candidates": parallel_candidates
        })

    return {
        "dependencies": all_dependencies,
        "parent_results": parent_results
    }
