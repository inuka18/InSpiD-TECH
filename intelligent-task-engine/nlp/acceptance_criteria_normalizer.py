
from typing import Any, Dict, List

def normalize_acceptance_criteria(
    criteria: Any,
    requirement_id: str = "REQ"
) -> List[Dict]:
    """
    Normalize acceptance criteria into a consistent structure.

    Supports:
    - Plain strings
    - Dictionaries with criterion_id and description
    - Dictionaries with id and text
    - Dictionaries with acceptance_criteria_id and criterion
    """

    if not isinstance(criteria, list):
        return []

    normalized = []

    for index, item in enumerate(criteria, start=1):

        if isinstance(item, str):
            criterion_id = f"{requirement_id}-AC{index:03d}"
            description = item

        elif isinstance(item, dict):
            criterion_id = (
                item.get("criterion_id")
                or item.get("acceptance_criteria_id")
                or item.get("id")
                or f"{requirement_id}-AC{index:03d}"
            )

            description = (
                item.get("description")
                or item.get("criterion")
                or item.get("text")
                or item.get("acceptance_criterion")
                or ""
            )

        else:
            continue

        criterion_id = str(criterion_id).strip()
        description = str(description).strip()

        if not description:
            continue

        normalized.append({
            "criterion_id": criterion_id,
            "description": description
        })

    return normalized
