
import json
from pathlib import Path
from jsonschema import validate, ValidationError


BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "datasets"
SCHEMA_DIR = BASE_DIR / "schemas"


def load_json(file_path):
    """Load JSON data from a file."""

    with open(file_path, "r", encoding="utf-8") as file:
        return json.load(file)


def load_requirement(requirement_path):
    """Load and validate a requirement."""

    requirement = load_json(requirement_path)

    schema_path = SCHEMA_DIR / "requirement_schema.json"
    schema = load_json(schema_path)

    try:
        validate(
            instance=requirement,
            schema=schema
        )

        print("Requirement validation successful.")

        return requirement

    except ValidationError as error:
        raise ValueError(
            f"Invalid requirement: {error.message}"
        )


def load_project_config(config_path=None):
    """Load project configuration."""

    if config_path is None:
        config_path = SCHEMA_DIR / "project_config.json"

    config = load_json(config_path)

    required_fields = [
        "project_id",
        "project_type",
        "methodology",
        "available_roles"
    ]

    for field in required_fields:
        if field not in config:
            raise ValueError(
                f"Missing project configuration: {field}"
            )

    return config


if __name__ == "__main__":

    requirement_path = (
        DATA_DIR / "sample_requirement.json"
    )

    requirement = load_requirement(
        requirement_path
    )

    project_config = load_project_config()

    print("\nREQUIREMENT INPUT")
    print(json.dumps(requirement, indent=4))

    print("\nPROJECT CONFIGURATION")
    print(json.dumps(project_config, indent=4))
