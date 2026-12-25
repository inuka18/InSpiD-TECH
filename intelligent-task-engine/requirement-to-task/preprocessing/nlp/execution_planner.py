
import networkx as nx


def build_execution_graph(subtasks, dependencies):
    """
    Build a directed graph using subtasks and their dependencies.

    Edge direction:
        predecessor -> successor
    """

    graph = nx.DiGraph()

    # Add every subtask, including disconnected subtasks.
    for task in subtasks:
        task_id = task.get("task_id")

        if not task_id:
            raise ValueError("A subtask is missing task_id.")

        if task_id in graph:
            raise ValueError(f"Duplicate subtask ID: {task_id}")

        graph.add_node(task_id, task=task)

    # Add dependency relationships.
    for dependency in dependencies:
        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if predecessor not in graph:
            raise ValueError(
                f"Unknown predecessor: {predecessor}"
            )

        if successor not in graph:
            raise ValueError(
                f"Unknown successor: {successor}"
            )

        if predecessor == successor:
            raise ValueError(
                f"Self-dependency detected: {predecessor}"
            )

        graph.add_edge(
            predecessor,
            successor,
            dependency_type=dependency.get(
                "dependency_type", "FS"
            ),
            confidence=dependency.get("confidence"),
            reason=dependency.get("reason")
        )

    return graph


def validate_execution_graph(graph):
    """
    Validate the complete dependency graph.
    """

    if not nx.is_directed_acyclic_graph(graph):

        cycles = list(nx.simple_cycles(graph))

        return {
            "is_valid": False,
            "error": "Circular dependencies detected.",
            "circular_dependencies": cycles
        }

    return {
        "is_valid": True,
        "error": None,
        "circular_dependencies": []
    }


def synchronize_depends_on(subtasks, graph):
    """
    Synchronize each subtask's depends_on field
    with the complete dependency graph.
    """

    updated_subtasks = []

    for task in subtasks:

        updated_task = task.copy()

        task_id = updated_task["task_id"]

        predecessors = sorted(
            list(graph.predecessors(task_id))
        )

        updated_task["depends_on"] = predecessors

        updated_subtasks.append(updated_task)

    return updated_subtasks


def identify_initial_ready_tasks(graph):
    """
    Tasks without predecessors can initially execute.
    """

    return sorted([
        task_id
        for task_id in graph.nodes
        if graph.in_degree(task_id) == 0
    ])


def calculate_execution_levels(graph):
    """
    Calculate dependency levels using longest-path
    distance from an initial ready task.

    Level 0 = No predecessors.
    Level 1 = Depends on Level 0.
    Level 2 = Depends on earlier levels.
    """

    levels = {}

    for task_id in nx.topological_sort(graph):

        predecessors = list(graph.predecessors(task_id))

        if not predecessors:
            levels[task_id] = 0

        else:
            levels[task_id] = (
                max(levels[p] for p in predecessors) + 1
            )

    grouped_levels = {}

    for task_id, level in levels.items():

        grouped_levels.setdefault(level, []).append(task_id)

    return {
        level: sorted(task_ids)
        for level, task_ids in sorted(grouped_levels.items())
    }


def identify_blocked_tasks(graph, completed_task_ids=None):
    """
    Identify tasks that are blocked by unfinished
    predecessors.

    A task is considered ready when all its direct
    predecessors are completed.
    """

    completed = set(completed_task_ids or [])

    unknown_completed = completed - set(graph.nodes)

    if unknown_completed:
        raise ValueError(
            f"Unknown completed task IDs: "
            f"{sorted(unknown_completed)}"
        )

    for task_id in completed:
        unfinished_predecessors = [
            predecessor
            for predecessor in graph.predecessors(task_id)
            if predecessor not in completed
        ]

        if unfinished_predecessors:
            raise ValueError(
                f"Task {task_id} cannot be completed because "
                f"its predecessors are unfinished: "
                f"{unfinished_predecessors}"
            )

    ready_tasks = []
    blocked_tasks = []

    for task_id in sorted(graph.nodes):

        if task_id in completed:
            continue

        unfinished_predecessors = [
            predecessor
            for predecessor in graph.predecessors(task_id)
            if predecessor not in completed
        ]

        if unfinished_predecessors:

            blocked_tasks.append({
                "task_id": task_id,
                "blocked_by": sorted(unfinished_predecessors)
            })

        else:
            ready_tasks.append(task_id)

    return {
        "ready_tasks": ready_tasks,
        "blocked_tasks": blocked_tasks
    }


def identify_parallel_candidates(levels):
    """
    Identify dependency-independent tasks
    within the same topological level.

    These are only parallel candidates.
    Resource constraints are checked later by C3.
    """

    return {
        level: task_ids
        for level, task_ids in levels.items()
        if len(task_ids) > 1
    }


def identify_independent_task_pairs(graph):
    """Return task pairs with no dependency path in either direction."""

    task_ids = sorted(graph.nodes)
    descendants = {
        task_id: nx.descendants(graph, task_id)
        for task_id in task_ids
    }

    return [
        {"task_a": task_a, "task_b": task_b}
        for index, task_a in enumerate(task_ids)
        for task_b in task_ids[index + 1:]
        if (
            task_b not in descendants[task_a]
            and task_a not in descendants[task_b]
        )
    ]


def generate_execution_plan(
    subtasks,
    dependencies,
    completed_task_ids=None,
    previous_completed_task_ids=None
):
    """
    Main Version 6 execution planning function.

    Compare the current completion state with the previous state to
    identify tasks that became ready during this update.
    """

    dependencies = list(dependencies)
    graph = build_execution_graph(
        subtasks,
        dependencies
    )

    validation = validate_execution_graph(graph)

    if not validation["is_valid"]:

        return {
            "success": False,
            "validation": validation,
            "execution_plan": None
        }

    # Keep the dependency information synchronized.
    updated_subtasks = synchronize_depends_on(
        subtasks,
        graph
    )

    # Calculate execution order.
    execution_order = list(nx.topological_sort(graph))

    # Find initial tasks.
    initial_ready_tasks = identify_initial_ready_tasks(
        graph
    )

    # Group tasks by dependency level.
    levels = calculate_execution_levels(graph)

    # Find candidates for parallel execution.
    parallel_candidates = identify_parallel_candidates(
        levels
    )

    # Compare readiness before and after the completion-state update.
    completed = set(completed_task_ids or [])
    previously_completed = set(previous_completed_task_ids or [])

    if not previously_completed.issubset(completed):
        raise ValueError(
            "Previously completed task IDs must also be in "
            "completed_task_ids."
        )

    execution_status = identify_blocked_tasks(
        graph,
        completed
    )
    previous_execution_status = identify_blocked_tasks(
        graph,
        previously_completed
    )
    currently_ready_tasks = execution_status["ready_tasks"]
    previously_ready_tasks = previous_execution_status["ready_tasks"]
    newly_ready_tasks = sorted(
        set(currently_ready_tasks) - set(previously_ready_tasks)
    )
    execution_status.update({
        "previously_ready_tasks": previously_ready_tasks,
        "newly_ready_tasks": newly_ready_tasks,
        "currently_ready_tasks": currently_ready_tasks
    })

    return {
        "success": True,

        "validation": validation,

        "updated_subtasks": updated_subtasks,

        "initial_ready_tasks": initial_ready_tasks,

        "execution_order": execution_order,

        "sequential_dependencies": dependencies,

        "independent_task_pairs": identify_independent_task_pairs(graph),

        "execution_levels": levels,

        "parallel_candidates": parallel_candidates,

        "execution_status": execution_status
    }
