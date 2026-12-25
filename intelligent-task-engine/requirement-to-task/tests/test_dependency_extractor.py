import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.dependency_extractor import extract_dependencies

from nlp.dependency_extractor import (
    extract_dependencies,
    validate_dependency_graph
)

def run_test(title, tasks):

    print("\n" + "=" * 60)
    print(title)
    print("=" * 60)

    result = extract_dependencies(tasks)

    print("\nGENERATED TASKS:")

    for task in result["tasks"]:
        print(
            task["task_id"],
            "->",
            task["task_name"]
        )

    print("\nDEPENDENCIES:")

    if result["dependencies"]:
        for dependency in result["dependencies"]:
            print(dependency)
    else:
        print("No explicit dependencies identified.")

    print("\nTASKS WITHOUT DETECTED DEPENDENCIES:")
    print(result["tasks_without_detected_dependencies"])

    print("\nEXECUTION ORDER:")
    print(result["execution_order"])

    print("\nVALIDATION:")
    print(result["validation"])


# TEST 1: Explicit BEFORE relationship
tasks_1 = [
    {
        "task_name": "Validate employee information",
        "source_action": "validate",
        "source_sentence":
            "The system shall validate employee information before storing employee details."
    },
    {
        "task_name": "Store employee details",
        "source_action": "store",
        "source_sentence":
            "The system shall validate employee information before storing employee details."
    }
]


# TEST 2: Explicit AFTER relationship
tasks_2 = [
    {
        "task_name": "Store employee details",
        "source_action": "store",
        "source_sentence":
            "The system shall store employee details after validating employee information."
    },
    {
        "task_name": "Validate employee information",
        "source_action": "validate",
        "source_sentence":
            "The system shall store employee details after validating employee information."
    }
]


# TEST 3: Explicit THEN relationship
tasks_3 = [
    {
        "task_name": "Generate sales reports",
        "source_action": "generate",
        "source_sentence":
            "The system shall generate sales reports and then display report results."
    },
    {
        "task_name": "Display report results",
        "source_action": "display",
        "source_sentence":
            "The system shall generate sales reports and then display report results."
    }
]


# TEST 4: No explicit dependency
tasks_4 = [
    {
        "task_name": "Create employee accounts",
        "source_action": "create",
        "source_sentence":
            "The system shall create employee accounts and assign user roles."
    },
    {
        "task_name": "Assign user roles",
        "source_action": "assign",
        "source_sentence":
            "The system shall create employee accounts and assign user roles."
    }
]


if __name__ == "__main__":

    run_test("TEST 1 - BEFORE", tasks_1)

    run_test("TEST 2 - AFTER", tasks_2)

    run_test("TEST 3 - THEN", tasks_3)

    run_test("TEST 4 - NO EXPLICIT DEPENDENCY", tasks_4)


# TEST 5: Circular dependency detection

tasks_5 = [
    {"task_id": "TASK-001", "task_name": "Create database"},
    {"task_id": "TASK-002", "task_name": "Create API"},
    {"task_id": "TASK-003", "task_name": "Build frontend"}
]

circular_dependencies = [
    {
        "predecessor": "TASK-001",
        "successor": "TASK-002",
        "dependency_type": "FS"
    },
    {
        "predecessor": "TASK-002",
        "successor": "TASK-003",
        "dependency_type": "FS"
    },
    {
        "predecessor": "TASK-003",
        "successor": "TASK-001",
        "dependency_type": "FS"
    }
]

cycle_result = validate_dependency_graph(
    tasks_5,
    circular_dependencies
)

print("\nTEST 5 - CIRCULAR DEPENDENCY")
print("Is valid DAG:", cycle_result["is_valid_dag"])
print("Circular dependencies:", cycle_result["circular_dependencies"])


# TEST 6: Invalid task reference

invalid_dependencies = [
    {
        "predecessor": "TASK-001",
        "successor": "TASK-999",
        "dependency_type": "FS"
    }
]

invalid_result = validate_dependency_graph(
    tasks_5,
    invalid_dependencies
)

print("\nTEST 6 - INVALID TASK REFERENCE")
print("Is valid DAG:", invalid_result["is_valid_dag"])
print("Invalid dependencies:", invalid_result["invalid_dependencies"])
