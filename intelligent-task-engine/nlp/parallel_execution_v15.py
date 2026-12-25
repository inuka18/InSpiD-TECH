
import networkx as nx


# =========================================================
# V15: PARALLEL EXECUTION INTELLIGENCE
# =========================================================

COMPLETED_STATUSES = {
    "completed",
    "complete",
    "done",
    "closed"
}


# ---------------------------------------------------------
# BASIC HELPERS
# ---------------------------------------------------------

def get_task_id(task):
    return (
        task.get("task_id")
        or task.get("suggested_subtask_id")
        or task.get("subtask_id")
    )


def get_task_status(task):
    return str(task.get("status", "todo")).strip().lower()


def is_completed(task):
    return get_task_status(task) in COMPLETED_STATUSES


def get_resource_demand(task):
    """
    Prefer explicit resource_requirements.

    Example:
        {
            "Backend Developer": 1,
            "QA Engineer": 1
        }

    Otherwise, each required_role consumes one unit.
    """

    explicit = task.get("resource_requirements")

    if isinstance(explicit, dict):
        demand = {}

        for role, amount in explicit.items():
            if not isinstance(amount, int) or amount < 0:
                raise ValueError(
                    f"Invalid resource requirement for {role}"
                )

            if amount > 0:
                demand[str(role)] = amount

        return demand

    roles = task.get("required_roles", [])

    if isinstance(roles, str):
        roles = [roles]

    return {
        str(role): 1
        for role in roles
        if role
    }


# ---------------------------------------------------------
# GRAPH CONSTRUCTION AND VALIDATION
# ---------------------------------------------------------

def build_execution_graph(work_items, dependencies):
    graph = nx.DiGraph()

    task_lookup = {}

    for task in work_items:
        task_id = get_task_id(task)

        if not task_id:
            raise ValueError("Every work item must have a stable ID.")

        if task_id in task_lookup:
            raise ValueError(f"Duplicate task ID: {task_id}")

        task_lookup[task_id] = task

    graph.add_nodes_from(task_lookup.keys())

    invalid_dependencies = []
    duplicate_dependencies = []

    accepted_edges = set()

    for dependency in dependencies:

        predecessor = dependency.get("predecessor")
        successor = dependency.get("successor")

        if (
            predecessor not in task_lookup
            or successor not in task_lookup
        ):
            invalid_dependencies.append({
                "dependency": dependency,
                "reason": "Invalid task reference"
            })
            continue

        if predecessor == successor:
            invalid_dependencies.append({
                "dependency": dependency,
                "reason": "Self dependency"
            })
            continue

        pair = (predecessor, successor)

        if pair in accepted_edges:
            duplicate_dependencies.append({
                "dependency": dependency,
                "reason": "Duplicate dependency"
            })
            continue

        accepted_edges.add(pair)
        graph.add_edge(predecessor, successor)

    return (
        graph,
        task_lookup,
        invalid_dependencies,
        duplicate_dependencies
    )


# ---------------------------------------------------------
# EXECUTION LEVELS
# ---------------------------------------------------------

def calculate_execution_levels(graph, task_lookup):
    """
    Tasks in the same topological generation have no
    dependency path between one another.

    This does not prove resource-feasible parallelism.
    """

    levels = []

    for level_number, nodes in enumerate(
        nx.topological_generations(graph)
    ):
        tasks = []

        for task_id in sorted(nodes):
            tasks.append({
                "task_id": task_id,
                "task_name": task_lookup[task_id].get(
                    "task_name",
                    task_lookup[task_id].get(
                        "suggested_subtask_name",
                        task_id
                    )
                ),
                "status": get_task_status(
                    task_lookup[task_id]
                )
            })

        levels.append({
            "level": level_number,
            "tasks": tasks
        })

    return levels


# ---------------------------------------------------------
# READY AND BLOCKED TASKS
# ---------------------------------------------------------

def identify_ready_and_blocked_tasks(
    graph,
    task_lookup
):
    ready_tasks = []
    blocked_tasks = []
    state_errors = []

    for task_id in graph.nodes:

        task = task_lookup[task_id]

        predecessors = list(
            graph.predecessors(task_id)
        )

        unfinished_predecessors = [
            predecessor
            for predecessor in predecessors
            if not is_completed(task_lookup[predecessor])
        ]

        if is_completed(task):
            if unfinished_predecessors:
                state_errors.append({
                    "task_id": task_id,
                    "reason": (
                        "Task is marked completed while "
                        "one or more predecessors are unfinished."
                    ),
                    "unfinished_predecessors": (
                        unfinished_predecessors
                    )
                })

            continue

        if unfinished_predecessors:
            blocked_tasks.append({
                "task_id": task_id,
                "blocked_by": unfinished_predecessors
            })
        else:
            ready_tasks.append(task_id)

    return {
        "ready_tasks": sorted(ready_tasks),
        "blocked_tasks": blocked_tasks,
        "state_errors": state_errors
    }


# ---------------------------------------------------------
# RESOURCE VALIDATION
# ---------------------------------------------------------

def validate_resource_capacity(resource_capacity):
    if resource_capacity is None:
        return None

    if not isinstance(resource_capacity, dict):
        raise ValueError(
            "resource_capacity must be a role-to-capacity dictionary."
        )

    validated = {}

    for role, capacity in resource_capacity.items():

        if not isinstance(capacity, int) or capacity < 0:
            raise ValueError(
                f"Invalid capacity for role: {role}"
            )

        validated[str(role)] = capacity

    return validated


def can_fit_task(task, current_usage, capacity):
    demand = get_resource_demand(task)

    for role, amount in demand.items():

        available = capacity.get(role, 0)
        already_used = current_usage.get(role, 0)

        if already_used + amount > available:
            return False

    return True


def add_task_demand(task, current_usage):
    for role, amount in get_resource_demand(task).items():
        current_usage[role] = (
            current_usage.get(role, 0) + amount
        )


def identify_resource_conflicts(
    work_items,
    resource_capacity
):
    """
    Identify individual tasks whose resource demand
    exceeds the available capacity.
    """

    conflicts = []

    for task in work_items:

        if is_completed(task):
            continue

        demand = get_resource_demand(task)

        for role, required in demand.items():

            available = resource_capacity.get(role, 0)

            if required > available:
                conflicts.append({
                    "task_id": get_task_id(task),
                    "role": role,
                    "required": required,
                    "available": available,
                    "reason": (
                        "Task requires more resources than "
                        "the available role capacity."
                    )
                })

    return conflicts


# ---------------------------------------------------------
# PARALLEL GROUP GENERATION
# ---------------------------------------------------------

def create_resource_feasible_groups(
    execution_levels,
    task_lookup,
    resource_capacity
):
    """
    Greedy resource-aware batching.

    Tasks in one group can execute together under the
    supplied role-capacity assumptions.

    Groups are recommendations, not fixed schedules.
    """

    parallel_groups = []
    resource_blocked_tasks = []

    for level in execution_levels:

        level_tasks = [
            item["task_id"]
            for item in level["tasks"]
            if not is_completed(task_lookup[item["task_id"]])
        ]

        batches = []

        for task_id in level_tasks:

            task = task_lookup[task_id]

            if not can_fit_task(
                task,
                {},
                resource_capacity
            ):
                resource_blocked_tasks.append({
                    "task_id": task_id,
                    "reason": (
                        "Task cannot fit within the available "
                        "resource capacity, even when running alone."
                    )
                })
                continue

            placed = False

            for batch in batches:

                if can_fit_task(
                    task,
                    batch["resource_usage"],
                    resource_capacity
                ):
                    batch["task_ids"].append(task_id)

                    add_task_demand(
                        task,
                        batch["resource_usage"]
                    )

                    placed = True
                    break

            if not placed:

                usage = {}

                add_task_demand(task, usage)

                batches.append({
                    "task_ids": [task_id],
                    "resource_usage": usage
                })

        for batch_number, batch in enumerate(batches, start=1):

            parallel_groups.append({
                "execution_level": level["level"],
                "batch": batch_number,
                "task_ids": batch["task_ids"],
                "resource_usage": batch["resource_usage"]
            })

    return parallel_groups, resource_blocked_tasks


# ---------------------------------------------------------
# MAIN V15 FUNCTION
# ---------------------------------------------------------

def analyze_parallel_execution_v15(
    work_items,
    dependencies,
    resource_capacity=None
):
    """
    V15 Parallel Execution Intelligence.

    Inputs:
        work_items:
            V14 work_items.

        dependencies:
            V14 all_dependencies.

        resource_capacity:
            Optional role capacity dictionary.

            Example:
                {
                    "Backend Developer": 2,
                    "Frontend Developer": 1,
                    "QA Engineer": 1
                }

    Notes:
        - Dependency levels are graph-based.
        - Resource groups use role-capacity assumptions.
        - No actual employee assignment is performed.
    """

    work_items = list(work_items or [])
    dependencies = list(dependencies or [])

    resource_capacity = validate_resource_capacity(
        resource_capacity
    )

    (
        graph,
        task_lookup,
        invalid_dependencies,
        duplicate_dependencies
    ) = build_execution_graph(
        work_items,
        dependencies
    )

    if invalid_dependencies or duplicate_dependencies:
        return {
            "version": "V15",
            "success": False,
            "reason": "Invalid or duplicate dependencies exist.",
            "execution_levels": [],
            "ready_tasks": [],
            "blocked_tasks": [],
            "resource_feasible_parallel_groups": [],
            "resource_conflicts": [],
            "validation": {
                "is_valid_dag": False,
                "invalid_dependencies": invalid_dependencies,
                "duplicate_dependencies": duplicate_dependencies,
                "circular_dependencies": []
            }
        }

    cycles = list(nx.simple_cycles(graph))

    if cycles:
        return {
            "version": "V15",
            "success": False,
            "reason": "Circular dependencies detected.",
            "execution_levels": [],
            "ready_tasks": [],
            "blocked_tasks": [],
            "resource_feasible_parallel_groups": [],
            "resource_conflicts": [],
            "validation": {
                "is_valid_dag": False,
                "invalid_dependencies": [],
                "duplicate_dependencies": [],
                "circular_dependencies": cycles
            }
        }

    execution_levels = calculate_execution_levels(
        graph,
        task_lookup
    )

    execution_state = identify_ready_and_blocked_tasks(
        graph,
        task_lookup
    )

    dependency_independent_pairs = []

    task_ids = sorted(graph.nodes)

    for i in range(len(task_ids)):
        for j in range(i + 1, len(task_ids)):

            task_a = task_ids[i]
            task_b = task_ids[j]

            if (
                not nx.has_path(graph, task_a, task_b)
                and not nx.has_path(graph, task_b, task_a)
            ):
                dependency_independent_pairs.append([
                    task_a,
                    task_b
                ])

    resource_conflicts = []
    resource_groups = []
    resource_blocked_tasks = []

    if resource_capacity is not None:

        resource_conflicts = identify_resource_conflicts(
            work_items,
            resource_capacity
        )

        (
            resource_groups,
            resource_blocked_tasks
        ) = create_resource_feasible_groups(
            execution_levels,
            task_lookup,
            resource_capacity
        )

    success = not execution_state["state_errors"]

    return {
        "version": "V15",
        "success": success,
        "work_items": work_items,
        "execution_levels": execution_levels,
        "ready_tasks": execution_state["ready_tasks"],
        "blocked_tasks": execution_state["blocked_tasks"],
        "state_errors": execution_state["state_errors"],
        "dependency_independent_pairs": (
            dependency_independent_pairs
        ),
        "resource_evaluation": (
            "evaluated"
            if resource_capacity is not None
            else "not_provided"
        ),
        "resource_feasible_parallel_groups": resource_groups,
        "resource_conflicts": resource_conflicts,
        "resource_blocked_tasks": resource_blocked_tasks,
        "validation": {
            "is_valid_dag": nx.is_directed_acyclic_graph(graph),
            "invalid_dependencies": [],
            "duplicate_dependencies": [],
            "circular_dependencies": []
        },
        "automation_note": (
            "Execution levels are dependency-based. "
            "Resource-feasible groups are estimates based on "
            "role capacities, not confirmed employee assignments. "
            "Actual scheduling must also consider availability, "
            "skills, leave and workload."
        )
    }
