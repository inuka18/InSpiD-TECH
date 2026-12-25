
import json
import shutil
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]

ORIGINAL_FILE = BASE_DIR / "output" / "REQ-101_duration_estimates.json"

REVIEW_FILE = (
    BASE_DIR / "output" / "pm_reviews" / "REQ-101"
    / "02_pm_review_duration.json"
)


def load_json(path):
    with open(path, "r", encoding="utf-8-sig") as file:
        return json.load(file)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=4, ensure_ascii=False)


def main():
    if not ORIGINAL_FILE.exists():
        raise FileNotFoundError(f"Original ML file not found: {ORIGINAL_FILE}")

    if not REVIEW_FILE.exists():
        raise FileNotFoundError(f"PM review file not found: {REVIEW_FILE}")

    original = load_json(ORIGINAL_FILE)
    review = load_json(REVIEW_FILE)

    # Create a backup before modifying the review file.
    backup_file = REVIEW_FILE.with_name(
        "02_pm_review_duration_before_baseline_backup.json"
    )

    shutil.copy2(REVIEW_FILE, backup_file)

    # Build original ML estimate lookup tables.
    original_subtasks = {
        item["task_id"]: item["estimated_effort_hours"]
        for item in original.get("subtask_estimates", [])
    }

    original_parents = {
        item["task_id"]: item["estimated_effort_hours"]
        for item in original.get("parent_task_estimates", [])
    }

    # Preserve original ML values and current PM edits.
    for item in review.get("subtask_estimates", []):
        task_id = item["task_id"]

        if task_id not in original_subtasks:
            raise ValueError(f"Original ML estimate missing for {task_id}")

        item["original_ml_estimate_hours"] = original_subtasks[task_id]

        item["pm_adjusted_estimate_hours"] = item.get(
            "estimated_effort_hours"
        )

        item["approved_estimate_hours"] = None

    for item in review.get("parent_task_estimates", []):
        task_id = item["task_id"]

        if task_id not in original_parents:
            raise ValueError(f"Original parent estimate missing for {task_id}")

        item["original_ml_estimate_hours"] = original_parents[task_id]

        item["pm_adjusted_estimate_hours"] = item.get(
            "estimated_effort_hours"
        )

        item["approved_estimate_hours"] = None

    save_json(REVIEW_FILE, review)

    print("\nBASELINE PRESERVATION SUCCESSFUL")
    print("Original ML file: unchanged")
    print("PM review file updated:", REVIEW_FILE)
    print("Backup created:", backup_file)

    print("\nT001-S01 verification:")
    for item in review.get("subtask_estimates", []):
        if item["task_id"] == "T001-S01":
            print("Original ML:", item["original_ml_estimate_hours"])
            print("PM adjusted:", item["pm_adjusted_estimate_hours"])
            print("Approved:", item["approved_estimate_hours"])


if __name__ == "__main__":
    main()
