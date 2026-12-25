"""Compatibility imports for the relocated duration inference pipeline."""

from pathlib import Path
import sys

_INFERENCE_DIR = Path(__file__).resolve().parent / "duration-estimation" / "inference"
if str(_INFERENCE_DIR) not in sys.path:
    sys.path.insert(0, str(_INFERENCE_DIR))

from duration_estimation_pipeline import *  # noqa: F401,F403,E402
