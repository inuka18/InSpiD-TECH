"""Inference entry point for requirement-to-task generation.

The generation pipeline remains in the compatibility ``nlp`` package so
existing imports and tests keep their established module paths.
"""

from nlp.requirements_to_tasks_pipeline_v18 import run_requirements_to_tasks_pipeline

__all__ = ["run_requirements_to_tasks_pipeline"]
