import json
from pathlib import Path
from pm_approval_workflow import save_for_pm_review
from nlp.task_decomposer import generate_tasks
from nlp.dependency_extractor import extract_dependencies
from nlp.role_recommender import recommend_roles_for_tasks
from nlp.context_aware_decomposer import (
    decompose_tasks_contextually
)
from nlp.subtask_dependency_builder import (
    build_subtask_dependency_result
)
from nlp.cross_parent_dependency_propagator import (
    build_complete_dependency_result
)
from nlp.execution_planner import generate_execution_plan
from nlp.advanced_dependency_analyzer import (
    analyze_advanced_dependencies
)
from nlp.requirement_classifier import classify_requirement

OUTPUT_DIR = Path(__file__).resolve().parent / "output"
OUTPUT_DIR.mkdir(exist_ok=True)


def apply_advanced_dependency_analysis(tasks, parent_dependencies):
    print("\n" + "=" * 60)
    print("VERSION 7: ADVANCED DEPENDENCY INTELLIGENCE")
    print("=" * 60)
    version7_result = analyze_advanced_dependencies(
        tasks=tasks,
        existing_dependencies=parent_dependencies
    )

    parent_dependencies = version7_result["all_dependencies"]
    print("\nINFERRED DEPENDENCIES:")
    for dependency in version7_result["inferred_dependencies"]:
        print(
            f"{dependency['predecessor']} -> "
            f"{dependency['successor']} | "
            f"{dependency['dependency_type']} | "
            f"Confidence: {dependency['confidence']}"
        )
        print("Reason:", dependency["reason"])

    print("\nDEPENDENCIES REQUIRING HUMAN REVIEW:")
    for item in version7_result["review_required"]:
        print(item)

    print("\nCONDITIONAL CANDIDATES:")
    for item in version7_result["conditional_candidates"]:
        print(item)

    print("\nVERSION 7 GRAPH VALIDATION:")
    print(
        "Valid DAG:",
        version7_result["validation"]["is_valid_dag"]
    )
    print(
        "Circular dependencies:",
        version7_result["validation"]["circular_dependencies"]
    )
    return parent_dependencies


def generate_backlog(requirement):
    required = ["requirement_id", "description"]
    missing = [key for key in required if not requirement.get(key)]
    if missing:
        raise ValueError(f"Missing required requirement fields: {missing}")

    req_id = requirement["requirement_id"]

    # VERSION 8: REQUIREMENT CLASSIFICATION
    requirement_text = requirement["description"]

    acceptance_criteria = requirement.get(
        "acceptance_criteria",
        []
    )

    if acceptance_criteria:
        requirement_text += " " + " ".join(
            acceptance_criteria
        )

    classification_result = classify_requirement(
        requirement_text
    )

    task_result = generate_tasks(requirement)
    tasks = task_result["tasks"]
    tasks = recommend_roles_for_tasks(tasks)

    parent_dependency_result = extract_dependencies(tasks)
    parent_dependencies = parent_dependency_result["dependencies"]
    parent_dependencies = apply_advanced_dependency_analysis(
        tasks,
        parent_dependencies
    )
    parent_execution_plan = generate_execution_plan(
        subtasks=tasks,
        dependencies=parent_dependencies,
        completed_task_ids=[]
    )

    subtasks = decompose_tasks_contextually(tasks)

    subtask_result = build_subtask_dependency_result(subtasks)
    within_parent_dependencies = subtask_result["dependencies"]

    boundary_map = {
        ("T001", "T002"): {
            "from": "T001-S02",
            "to": "T002-S01"
        }
    }

    complete_result = build_complete_dependency_result(
        subtasks=subtasks,
        parent_dependencies=parent_dependencies,
        existing_subtask_dependencies=within_parent_dependencies,
        boundary_map=boundary_map
    )

    dependencies_by_successor = {}
    for dependency in complete_result["dependencies"]:
        dependencies_by_successor.setdefault(
            dependency["successor"],
            []
        ).append(dependency["predecessor"])

    for subtask in subtasks:
        subtask["depends_on"] = dependencies_by_successor.get(
            subtask["task_id"],
            []
        )

    final_output = {
        "requirement_id": req_id,
        "requirement_classification": classification_result,
        "nlp_analysis": task_result["nlp_analysis"],
        "parent_tasks": tasks,
        "subtasks": subtasks,
        "parent_dependencies": parent_dependencies,
        "parent_execution_plan": parent_execution_plan,
        "within_parent_dependencies": within_parent_dependencies,
        "dependencies": complete_result["dependencies"],
        "dependency_validation": {
            "is_valid_dag": complete_result["is_valid_dag"],
            "invalid_dependencies": complete_result["invalid_dependencies"],
            "circular_dependencies":
                complete_result["circular_dependencies"]
        }
    }

    output_file = OUTPUT_DIR / f"{req_id}_backlog.json"
    output_file.write_text(
        json.dumps(final_output, indent=4, ensure_ascii=False),
        encoding="utf-8"
    )
    save_for_pm_review(
        requirement_id=req_id,
        phase="tasks",
        generated_data=final_output
    )
    return final_output

if __name__ == "__main__":
    sample_requirements = [
        {
            "requirement_id": "REQ-101",
            "description": (
                "The system shall allow administrators to "
                "create employee accounts and assign user roles."
            ),
            "acceptance_criteria": []
        },
        {
            "requirement_id": "REQ-102",
            "description": (
                "The system shall generate monthly sales reports "
                "and display report results."
            ),
            "acceptance_criteria": []
        },
        {
            "requirement_id": "REQ-103",
            "description": (
                "The system shall allow customers to upload "
                "profile pictures and update their personal information."
            ),
            "acceptance_criteria": []
        },
        {
            "requirement_id": "REQ-104",
            "description": (
                "The system shall send a verification email "
                "to customers. After receiving the email, customers "
                "must verify their email addresses using the "
                "verification link."
            ),
            "acceptance_criteria": []
        },
        {
            "requirement_id": "REQ-105",
            "description": (
                "The system shall allow managers to approve "
                "or reject employee leave requests."
            ),
            "acceptance_criteria": []
        }
    ]

    for requirement in sample_requirements:
        print("\n" + "=" * 60)
        print("REQUIREMENT:", requirement["requirement_id"])
        print("=" * 60)

        # generate_backlog runs Versions 1-5; its Version 7 analysis
        # updates parent dependencies before Version 5 builds the graph.
        backlog = generate_backlog(requirement)

        print("\nVERSION 8: REQUIREMENT CLASSIFICATION")

        classification = backlog["requirement_classification"]

        print("Main category:", classification["category"])
        print("Subcategory:", classification["subcategory"])

        print("Matched categories:")
        print(classification["matched_categories"])

        print("Category scores:")
        print(classification["scores"])

        print("\nEXTRACTED NLP ACTIONS")
        for action in backlog["nlp_analysis"]["actions"]:
            print(action)

        print("\nGENERATED PARENT TASKS")
        for task in backlog["parent_tasks"]:
            print(task["task_id"], "->", task["task_name"])

        print("\nSEQUENTIAL PARENT DEPENDENCIES")
        for dependency in backlog["parent_dependencies"]:
            print(
                dependency["predecessor"],
                "->",
                dependency["successor"]
            )

        parent_plan = backlog["parent_execution_plan"]
        print("\nINDEPENDENT PARENT TASK PAIRS")
        for pair in parent_plan["independent_task_pairs"]:
            print(pair["task_a"], "<->", pair["task_b"])
        if not parent_plan["independent_task_pairs"]:
            print("None")

        print("\nPARENT PARALLEL CANDIDATES (RESOURCE CHECK REQUIRED)")
        for level, task_ids in parent_plan["parallel_candidates"].items():
            print(f"Level {level}: {task_ids}")
        if not parent_plan["parallel_candidates"]:
            print("None")

        print("\nONE VALID PARENT TOPOLOGICAL ORDER (NOT A REQUIRED SEQUENCE)")
        if parent_plan["success"]:
            print(parent_plan["execution_order"])
        else:
            print(parent_plan["validation"])

        print("\nGENERATED SUBTASKS")
        for task in backlog["subtasks"]:
            print(task["task_id"], "->", task["task_name"])

        complete_dependencies = backlog["dependencies"]
        print("\nCOMPLETE DEPENDENCY GRAPH")
        for dependency in complete_dependencies:
            print(
                dependency["predecessor"],
                "->",
                dependency["successor"]
            )

        print("\nVERSION 5: FINAL GRAPH VALIDATION")
        print(
            "Valid DAG:",
            backlog["dependency_validation"]["is_valid_dag"]
        )
        print(
            "Circular dependencies:",
            backlog["dependency_validation"]["circular_dependencies"]
        )

        version6_result = generate_execution_plan(
            subtasks=backlog["subtasks"],
            dependencies=complete_dependencies,
            completed_task_ids=[]
        )

        if version6_result["success"]:
            print("\n" + "=" * 60)
            print("VERSION 6: EXECUTION PLANNING")
            print("=" * 60)
            print("\nINITIAL READY TASKS:")
            print(version6_result["initial_ready_tasks"])
            print("\nEXECUTION ORDER:")
            print(version6_result["execution_order"])
            print("\nSEQUENTIAL SUBTASK DEPENDENCIES:")
            for dependency in version6_result["sequential_dependencies"]:
                print(
                    dependency["predecessor"],
                    "->",
                    dependency["successor"]
                )
            print("\nINDEPENDENT SUBTASK PAIRS:")
            for pair in version6_result["independent_task_pairs"]:
                print(pair["task_a"], "<->", pair["task_b"])
            if not version6_result["independent_task_pairs"]:
                print("None")
            print("\nEXECUTION LEVELS:")
            for level, task_ids in version6_result["execution_levels"].items():
                print(f"Level {level}: {task_ids}")
            print("\nPARALLEL CANDIDATES (RESOURCE CHECK REQUIRED):")
            for level, task_ids in version6_result["parallel_candidates"].items():
                print(f"Level {level}: {task_ids}")
            print("\nCURRENT EXECUTION STATUS:")
            print(
                "Currently ready:",
                version6_result["execution_status"][
                    "currently_ready_tasks"
                ]
            )
            print(
                "Blocked:",
                version6_result["execution_status"]["blocked_tasks"]
            )
            print("\nDEPENDENCY SYNCHRONIZATION:")
            for task in version6_result["updated_subtasks"]:
                print(task["task_id"], "depends_on:", task["depends_on"])
        else:
            print("\nVERSION 6 FAILED")
            print(version6_result["validation"])

        if backlog["subtasks"]:
            completed_tasks = [backlog["subtasks"][0]["task_id"]]
            updated_plan = generate_execution_plan(
                subtasks=backlog["subtasks"],
                dependencies=complete_dependencies,
                completed_task_ids=completed_tasks,
                previous_completed_task_ids=[]
            )
            print("\nVERSION 6: DYNAMIC READINESS TEST")
            print("\nCOMPLETED TASKS:")
            print(completed_tasks)
            print("\nPREVIOUSLY READY TASKS:")
            print(
                updated_plan["execution_status"][
                    "previously_ready_tasks"
                ]
            )
            print("\nNEWLY READY TASKS:")
            print(
                updated_plan["execution_status"]["newly_ready_tasks"]
            )
            print("\nCURRENTLY READY TASKS:")
            print(
                updated_plan["execution_status"][
                    "currently_ready_tasks"
                ]
            )
            print("\nSTILL BLOCKED TASKS:")
            print(updated_plan["execution_status"]["blocked_tasks"])

        print(
            f"\nSaved backlog to: "
            f"{OUTPUT_DIR / (requirement['requirement_id'] + '_backlog.json')}"
        )
