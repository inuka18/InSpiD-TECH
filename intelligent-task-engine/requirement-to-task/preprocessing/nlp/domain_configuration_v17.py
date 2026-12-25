
import json
import re
from pathlib import Path


# =========================================================
# V17: DOMAIN CONFIGURATION ENGINE
# =========================================================

DEFAULT_PROFILE = "generic"


def get_profiles_directory():
    project_root = Path(__file__).resolve().parents[2]
    return project_root / "schemas" / "domain_profiles"


def validate_profile(profile):
    required_fields = [
        "domain_id",
        "domain_name",
        "actions",
        "roles",
        "dependency_rules",
        "task_templates",
        "quality_rules"
    ]

    errors = []

    for field in required_fields:
        if field not in profile:
            errors.append(f"Missing required field: {field}")

    if errors:
        return {
            "valid": False,
            "errors": errors
        }

    if not isinstance(profile["actions"], dict):
        errors.append("actions must be a dictionary")

    if not isinstance(profile["roles"], list):
        errors.append("roles must be a list")

    if not isinstance(profile["dependency_rules"], list):
        errors.append("dependency_rules must be a list")

    if not isinstance(profile["task_templates"], dict):
        errors.append("task_templates must be a dictionary")

    if not isinstance(profile["quality_rules"], dict):
        errors.append("quality_rules must be a dictionary")

    for action, synonyms in profile.get("actions", {}).items():
        if not isinstance(action, str) or not isinstance(synonyms, list):
            errors.append(f"Invalid action configuration: {action}")

    for role in profile.get("roles", []):
        if not isinstance(role, dict) or not role.get("name"):
            errors.append("Every role must have a name")

    for rule in profile.get("dependency_rules", []):
        if not isinstance(rule, dict):
            errors.append("Dependency rule must be an object")
            continue

        if not rule.get("before") or not rule.get("after"):
            errors.append("Dependency rule requires before and after")

    return {
        "valid": len(errors) == 0,
        "errors": errors
    }


def load_domain_profile(
    domain_id=DEFAULT_PROFILE,
    profiles_dir=None
):
    # Prevent path traversal through a profile ID.
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", domain_id or ""):
        raise ValueError("Invalid domain profile ID")

    directory = (
        Path(profiles_dir)
        if profiles_dir
        else get_profiles_directory()
    )

    profile_path = directory / f"{domain_id}.json"

    if not profile_path.is_file():
        raise FileNotFoundError(
            f"Domain profile not found: {domain_id}"
        )

    with profile_path.open("r", encoding="utf-8") as file:
        profile = json.load(file)

    result = validate_profile(profile)

    if not result["valid"]:
        raise ValueError(
            "Invalid domain profile: "
            + "; ".join(result["errors"])
        )

    if profile["domain_id"] != domain_id:
        raise ValueError(
            "Profile ID does not match its filename"
        )

    return profile


def get_available_roles(profile):
    return [
        role["name"]
        for role in profile.get("roles", [])
    ]


def resolve_action(action_text, profile):
    action_text = action_text.lower().strip()

    for canonical_action, synonyms in (
        profile.get("actions", {}).items()
    ):
        if action_text == canonical_action.lower():
            return canonical_action

        for synonym in synonyms:
            if action_text == synonym.lower():
                return canonical_action

    return None


def get_action_synonyms(profile):
    result = {}

    for canonical_action, synonyms in (
        profile.get("actions", {}).items()
    ):
        result[canonical_action] = list(synonyms)

    return result


def get_task_templates(action, profile):
    return profile.get(
        "task_templates", {}
    ).get(action, [])


def get_dependency_rules(profile):
    return profile.get("dependency_rules", [])


def get_quality_rules(profile):
    return profile.get("quality_rules", {})


def get_domain_configuration(domain_id="generic"):
    profile = load_domain_profile(domain_id)

    return {
        "domain_id": profile["domain_id"],
        "domain_name": profile["domain_name"],
        "available_roles": get_available_roles(profile),
        "action_synonyms": get_action_synonyms(profile),
        "dependency_rules": get_dependency_rules(profile),
        "task_templates": profile.get("task_templates", {}),
        "quality_rules": get_quality_rules(profile),
        "validation": validate_profile(profile)
    }
