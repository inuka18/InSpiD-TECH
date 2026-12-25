
from pathlib import Path
import json
import sys

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import Any, Dict, Optional
from pydantic import BaseModel, Field

ENGINE_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE_ROOT))
sys.path.insert(0, str(ENGINE_ROOT / "requirement-to-task" / "inference"))
sys.path.insert(0, str(ENGINE_ROOT / "duration-estimation" / "inference"))
from requirement_inference import run_requirements_to_tasks_pipeline
from integrated_requirement_duration_pipeline import (
    run_duration_estimation_pipeline,
)
from pm_approval_workflow import save_for_pm_review, validate_tasks

app = FastAPI(
    title="InSpiD TECH Intelligent Task Engine API",
    description="API for requirement-driven adaptive scheduling",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = ENGINE_ROOT

PROJECT_DIR = (
    BASE_DIR / "output" / "projects" / "PROJECT-001"
)

REVIEW_FILE = PROJECT_DIR / "project_pm_review_duration.json"
APPROVED_FILE = PROJECT_DIR / "project_approved_duration.json"


class RequirementInput(BaseModel):
    requirement_id: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)

    acceptance_criteria: list[Dict[str, Any]] = Field(
        default_factory=list
    )

    project_config: Dict[str, Any] = Field(
        default_factory=dict
    )

    domain_id: Optional[str] = None

    min_confidence: float = Field(
        default=0.80,
        ge=0,
        le=1
    )

    resource_capacity: Optional[Dict[str, Any]] = None

    quality_config: Optional[Dict[str, Any]] = None


class DurationEstimationInput(RequirementInput):
    approved_tasks: Dict[str, Any]


@app.get("/health")
def health_check():
    return {
        "success": True,
        "message": "Intelligent Task Engine API is running"
    }


@app.post("/ml/requirements/generate-tasks")
def generate_tasks_for_backend(data: RequirementInput):
    """Stateless inference endpoint; the Node backend owns PM review and storage."""
    requirement = {
        "requirement_id": data.requirement_id.strip(),
        "description": data.description.strip(),
        "acceptance_criteria": data.acceptance_criteria,
    }
    if not requirement["requirement_id"] or not requirement["description"]:
        raise HTTPException(status_code=422, detail="Requirement ID and description are required")

    try:
        result = run_requirements_to_tasks_pipeline(
            requirement=requirement,
            project_config=data.project_config,
            domain_id=data.domain_id,
            min_confidence=data.min_confidence,
            resource_capacity=data.resource_capacity,
            quality_config=data.quality_config,
        )
        return {"success": True, "result": result}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Task generation failed: {str(exc)}")


@app.post("/ml/requirements/estimate-durations")
def estimate_approved_task_durations(data: DurationEstimationInput):
    """Estimate PM-approved task durations without taking ownership of approval state."""
    requirement = {
        "requirement_id": data.requirement_id.strip(),
        "description": data.description.strip(),
        "acceptance_criteria": data.acceptance_criteria,
    }
    try:
        result = run_duration_estimation_pipeline(
            requirement=requirement,
            project_config=data.project_config,
            save_output=False,
            create_pm_review=False,
            approved_tasks_data=data.approved_tasks,
            enforce_review_state=False,
        )
        return {"success": True, "result": result}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Duration estimation failed: {str(exc)}")


@app.get("/api/projects/{project_id}/status")
def get_project_status(project_id: str):

    if project_id != "PROJECT-001":
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    if not REVIEW_FILE.exists():
        raise HTTPException(
            status_code=404,
            detail="Project review file not found"
        )

    try:
        with open(REVIEW_FILE, "r", encoding="utf-8") as file:
            review = json.load(file)

        summary = review.get("summary", {})
        approval = review.get("approval_details", {})
        model = review.get("duration_model", {})

        return {
            "success": True,
            "project_id": review.get("project_id"),
            "project_name": review.get("project_name"),
            "pipeline_version": review.get("pipeline_version"),

            "summary": {
                "requirement_count": summary.get("requirement_count"),
                "parent_task_count": summary.get("parent_task_count"),
                "subtask_count": summary.get("subtask_count"),
                "dependency_count": summary.get("dependency_count"),
                "total_estimated_effort_hours": summary.get(
                    "total_estimated_effort_hours"
                )
            },

            "duration_model": {
                "model_name": model.get("model_name"),
                "target_unit": model.get("target_unit"),
                "training_data": model.get("training_data")
            },

            "approval_details": approval,

            "approved_file_exists": APPROVED_FILE.exists()
        }

    except json.JSONDecodeError:
        raise HTTPException(
            status_code=500,
            detail="Project review JSON is invalid"
        )


def build_pm_task_review(result, requirement):
    """
    Convert V18 nested task output into the existing
    PM approval workflow format.
    """

    parent_tasks = []
    subtasks = []
    dependencies = []

    requirement_id = result["requirement_id"]

    # -------------------------------------------------
    # 1. CONVERT PARENT TASKS AND FLATTEN SUBTASKS
    # -------------------------------------------------

    for parent in result.get("generated_tasks", []):

        parent_id = parent["task_id"]

        parent_record = {
            key: value
            for key, value in parent.items()
            if key != "subtasks"
        }

        parent_record.update({
            "task_id": parent_id,
            "requirement_id": requirement_id,
            "status": "Pending Review",

            # V18 suggestions are not PM approvals.
            "suggested_acceptance_criteria_ids":
                parent.get("suggested_acceptance_criteria_ids", []),

            # PM decision fields start empty.
            "acceptance_criteria_ids": [],
            "rejected_acceptance_criteria_ids": [],
        })

        parent_tasks.append(parent_record)

        # Flatten the nested subtasks.
        for subtask in parent.get("subtasks", []):

            subtask_id = subtask["subtask_id"]

            subtask_record = {
                key: value
                for key, value in subtask.items()
                if key != "subtask_id"
            }

            subtask_record.update({
                "task_id": subtask_id,
                "task_name": subtask.get("subtask_name", ""),
                "parent_task_id": parent_id,
                "requirement_id": requirement_id,
                "status": "Pending Review",

                "suggested_acceptance_criteria_ids": [],
                "acceptance_criteria_ids": [],
                "rejected_acceptance_criteria_ids": [],
            })

            subtasks.append(subtask_record)

    # -------------------------------------------------
    # 2. PRESERVE V18 DEPENDENCIES
    # -------------------------------------------------

    dependencies = [
        dict(edge)
        for edge in result.get("final_dependencies", [])
    ]

    # Group dependencies belonging to the same parent.
    within_parent_dependencies = []

    for edge in dependencies:

        predecessor = edge.get("predecessor", "")

        parent_id = (
            predecessor.split("-S")[0]
            if "-S" in predecessor
            else None
        )

        edge_copy = dict(edge)

        if parent_id:
            edge_copy["parent_task_id"] = parent_id

        edge_copy["requirement_id"] = requirement_id

        within_parent_dependencies.append(edge_copy)

    # -------------------------------------------------
    # 3. BUILD PM REVIEW DATA
    # -------------------------------------------------

    pm_review_data = {
        "requirement_id": requirement_id,

        "requirement_description":
            requirement.get("description", ""),

        "acceptance_criteria":
            requirement.get("acceptance_criteria", []),

        "requirement_classification":
            result.get("requirement_classification", {}),

        "nlp_analysis":
            result.get("nlp_analysis", {}),

        "parent_tasks": parent_tasks,

        "subtasks": subtasks,

        "parent_dependencies":
            result.get("parent_dependencies", []),

        "parent_execution_plan": {
            "success": True,
            "source": "V18",
            "parallel_execution":
                result.get("parallel_execution", {}),
        },

        "within_parent_dependencies":
            within_parent_dependencies,

        "dependencies": dependencies,

        "dependency_validation":
            result.get("dependency_analysis", {}),

        "parallel_execution":
            result.get("parallel_execution", {}),

        "quality_analysis":
            result.get("quality_analysis", {}),

        "human_review":
            result.get("human_review", {}),

        "summary":
            result.get("summary", {}),
    }

    return pm_review_data


@app.post("/api/requirements/generate-tasks")
def generate_requirement_tasks(data: RequirementInput):

    requirement = {
        "requirement_id": data.requirement_id.strip(),
        "description": data.description.strip(),
        "acceptance_criteria": data.acceptance_criteria,
    }

    if not requirement["requirement_id"]:
        raise HTTPException(
            status_code=400,
            detail="Requirement ID is required."
        )

    if not requirement["description"]:
        raise HTTPException(
            status_code=400,
            detail="Requirement description is required."
        )

    try:
        result = run_requirements_to_tasks_pipeline(
            requirement=requirement,
            project_config=data.project_config,
            domain_id=data.domain_id,
            min_confidence=data.min_confidence,
            resource_capacity=data.resource_capacity,
            quality_config=data.quality_config,
        )

        pm_review_data = build_pm_task_review(result, requirement)
        validation_errors = validate_tasks(pm_review_data)
        if validation_errors:
            raise ValueError(
                f"PM review validation failed: {validation_errors}"
            )
        save_for_pm_review(
            requirement["requirement_id"],
            "tasks",
            pm_review_data
        )
        result["pm_review_status"] = "PENDING_PM_REVIEW"
        result["pm_review_saved"] = True
        return result

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Task generation failed: {str(exc)}"
        )
