
import networkx as nx


def group_subtasks_by_parent(subtasks):
    """
    Group generated subtasks using their parent_task_id.
    """

    parent_groups = {}

    for task in subtasks:
        parent_id = task.get("parent_task_id")

        parent_groups.setdefault(parent_id, []).append(task)

    return parent_groups


def propagate_parent_dependencies(
    subtasks,
    parent_dependencies,
    existing_subtask_dependencies=None,
    boundary_map=None
):
    """
    Propagate dependencies between parent tasks to their subtasks.

    Default:
        Last subtask of predecessor parent
        ->
        First subtask of successor parent.

    Optional boundary_map:
        Allows selecting more suitable child tasks manually.

    Example:
        {
            ("T001", "T002"): {
                "from": "T001-S02",
                "to": "T002-S01"
            }
        }
    """

    if existing_subtask_dependencies is None:
        existing_subtask_dependencies = []

    if boundary_map is None:
        boundary_map = {}

    parent_groups = group_subtasks_by_parent(subtasks)

    generated_dependencies = []

    for parent_dependency in parent_dependencies:

        predecessor_parent = parent_dependency["predecessor"]
        successor_parent = parent_dependency["successor"]

        # Check whether both parent tasks have subtasks.
        if predecessor_parent not in parent_groups:
            continue

        if successor_parent not in parent_groups:
            continue

        predecessor_subtasks = parent_groups[predecessor_parent]
        successor_subtasks = parent_groups[successor_parent]

        # Check whether a custom child-task mapping exists.
        custom_mapping = boundary_map.get(
            (predecessor_parent, successor_parent)
        )

        if custom_mapping:

            predecessor_id = custom_mapping["from"]
            successor_id = custom_mapping["to"]

        else:

            # Default boundary mapping.
            predecessor_id = predecessor_subtasks[-1]["task_id"]
            successor_id = successor_subtasks[0]["task_id"]

        # Make sure selected subtasks actually belong
        # to the expected parent tasks.
        predecessor_ids = {
            task["task_id"]
            for task in predecessor_subtasks
        }

        successor_ids = {
            task["task_id"]
            for task in successor_subtasks
        }

        if (
            predecessor_id not in predecessor_ids
            or successor_id not in successor_ids
        ):
            continue

        generated_dependencies.append({
            "predecessor": predecessor_id,
            "successor": successor_id,
            "dependency_type": parent_dependency.get(
                "dependency_type", "FS"
            ),
            "confidence": parent_dependency.get(
                "confidence", 0.90
            ),
            "reason": (
                "Cross-parent dependency propagated "
                "from parent task relationship"
            ),
            "predecessor_parent_id": predecessor_parent,
            "successor_parent_id": successor_parent,
            "requirement_id": (
                parent_dependency.get("requirement_id")
                or predecessor_subtasks[0].get("requirement_id")
            )
        })

    # Combine Version 4 dependencies with new dependencies.
    normalized_existing_dependencies = [
        {
            **dependency,
            "reason": dependency.get(
                "reason",
                "Existing within-parent subtask dependency"
            )
        }
        for dependency in existing_subtask_dependencies
    ]

    all_dependencies = (
        normalized_existing_dependencies + generated_dependencies
    )

    # Remove duplicate dependency relationships.
    unique_dependencies = []
    seen_edges = set()

    for dependency in all_dependencies:

        edge = (
            dependency["predecessor"],
            dependency["successor"]
        )

        if edge not in seen_edges:
            seen_edges.add(edge)
            unique_dependencies.append(dependency)

    return {
        "dependencies": unique_dependencies,
        "propagated_dependencies": generated_dependencies
    }


def validate_complete_dependency_graph(subtasks, dependencies):
    """
    Validate the complete graph containing:
    1. Within-parent dependencies.
    2. Cross-parent dependencies.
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

        if (
            predecessor not in task_ids
            or successor not in task_ids
        ):
            invalid_dependencies.append({
                **dependency,
                "error": "Invalid subtask reference"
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

    circular_dependencies = []

    if not is_dag:
        circular_dependencies = list(
            nx.simple_cycles(graph)
        )

    return {
        "graph": graph,
        "is_graph_dag": is_dag,
        "is_valid_dag": (
            is_dag and len(invalid_dependencies) == 0
        ),
        "invalid_dependencies": invalid_dependencies,
        "circular_dependencies": circular_dependencies
    }


def build_complete_dependency_result(
    subtasks,
    parent_dependencies,
    existing_subtask_dependencies,
    boundary_map=None
):
    """
    Main Version 5 function.
    """

    propagation_result = propagate_parent_dependencies(
        subtasks=subtasks,
        parent_dependencies=parent_dependencies,
        existing_subtask_dependencies=existing_subtask_dependencies,
        boundary_map=boundary_map
    )

    all_dependencies = propagation_result["dependencies"]

    validation = validate_complete_dependency_graph(
        subtasks,
        all_dependencies
    )

    return {
        "dependencies": all_dependencies,
        "propagated_dependencies": propagation_result[
            "propagated_dependencies"
        ],
        "is_valid_dag": validation["is_valid_dag"],
        "invalid_dependencies": validation[
            "invalid_dependencies"
        ],
        "circular_dependencies": validation[
            "circular_dependencies"
        ],
        "graph": validation["graph"]
    }
