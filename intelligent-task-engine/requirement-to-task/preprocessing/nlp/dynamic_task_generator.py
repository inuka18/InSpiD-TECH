
import re

from nlp.context_analyzer import analyze_requirement_context
from nlp.acceptance_criteria_mapper import map_acceptance_criteria
from nlp.acceptance_criteria_decomposer import (
    decompose_acceptance_criteria
)
from nlp.acceptance_criteria_coverage import (
    analyze_acceptance_criteria_coverage
)
from nlp.task_quality_evaluator_v16 import evaluate_task_quality
from nlp.domain_configuration_v17 import (
    load_domain_profile,
    resolve_action,
    get_available_roles,
    get_task_templates
)
from nlp.acceptance_criteria_normalizer import (
    normalize_acceptance_criteria
)

# ---------------------------------------------------------
# 1. ROLE RECOMMENDATION
# ---------------------------------------------------------

CONTEXT_ROLE_MAP = {
    "authentication": ["Backend Developer", "QA Engineer"],
    "user_management": ["Backend Developer", "Frontend Developer"],
    "image_management": ["Backend Developer", "Frontend Developer", "QA Engineer"],
    "document_management": ["Backend Developer", "Frontend Developer", "QA Engineer"],
    "reporting": ["Backend Developer", "Frontend Developer", "QA Engineer"],
    "payment": ["Backend Developer", "QA Engineer"],
    "notification": ["Backend Developer", "QA Engineer"],
    "data_management": ["Backend Developer", "Database Developer"],
    "leave_management": ["Backend Developer", "Frontend Developer", "QA Engineer"],
    "integration": ["Backend Developer", "DevOps Engineer", "QA Engineer"],
    "general": ["Software Developer", "QA Engineer"]
}

ACTION_ROLE_MAP = {
    "create": ["Backend Developer"],
    "register": ["Backend Developer"],
    "upload": ["Backend Developer", "Frontend Developer"],
    "download": ["Backend Developer", "Frontend Developer"],
    "update": ["Backend Developer", "Frontend Developer"],
    "delete": ["Backend Developer"],
    "retrieve": ["Backend Developer", "Database Developer"],
    "store": ["Backend Developer", "Database Developer"],
    "save": ["Backend Developer", "Database Developer"],
    "send": ["Backend Developer"],
    "generate": ["Backend Developer"],
    "display": ["Frontend Developer"],
    "show": ["Frontend Developer"],
    "verify": ["Backend Developer", "QA Engineer"],
    "validate": ["Backend Developer", "QA Engineer"],
    "approve": ["Backend Developer", "Frontend Developer"],
    "reject": ["Backend Developer", "Frontend Developer"],
    "assign": ["Backend Developer"],
    "search": ["Backend Developer", "Frontend Developer"],
    "filter": ["Backend Developer", "Frontend Developer"],
    "export": ["Backend Developer"],
    "import": ["Backend Developer", "Database Developer"],
    "process": ["Backend Developer", "QA Engineer"]
}


# ---------------------------------------------------------
# 2. ACTION LIFECYCLE STAGES
# ---------------------------------------------------------

ACTION_STAGES = {
    "create": [
        "Define required fields and validation rules",
        "Implement the creation operation",
        "Persist the created information",
        "Verify successful creation"
    ],

    "register": [
        "Define registration information and rules",
        "Implement the registration operation",
        "Save the registered information",
        "Verify the registration workflow"
    ],

    "upload": [
        "Define accepted file types and upload constraints",
        "Implement the upload interface and operation",
        "Validate and store the uploaded file",
        "Verify successful file access"
    ],

    "download": [
        "Identify the information or file to download",
        "Implement the download operation",
        "Validate download permissions",
        "Verify the downloaded output"
    ],

    "update": [
        "Identify fields that can be updated",
        "Implement the update operation",
        "Validate and save the updated information",
        "Verify the updated information"
    ],

    "delete": [
        "Define deletion rules and permissions",
        "Implement the deletion operation",
        "Handle related data safely",
        "Verify the deletion result"
    ],

    "retrieve": [
        "Identify the required data and retrieval conditions",
        "Implement the data retrieval operation",
        "Handle missing or unavailable data",
        "Verify the retrieved result"
    ],

    "store": [
        "Define the data structure and storage rules",
        "Implement data persistence",
        "Handle storage errors",
        "Verify stored information"
    ],

    "save": [
        "Define the information to be saved",
        "Implement the save operation",
        "Handle save failures",
        "Verify successful saving"
    ],

    "send": [
        "Identify the recipient and message content",
        "Configure the communication mechanism",
        "Implement the sending operation",
        "Verify successful delivery handling"
    ],

    "generate": [
        "Identify the required output and input data",
        "Implement the generation logic",
        "Format the generated output",
        "Verify output correctness"
    ],

    "display": [
        "Identify the information to display",
        "Implement the presentation interface",
        "Handle empty and unavailable data",
        "Verify the displayed information"
    ],

    "show": [
        "Identify the information to present",
        "Implement the presentation interface",
        "Verify the displayed result"
    ],

    "verify": [
        "Define verification conditions",
        "Implement the verification logic",
        "Handle successful and unsuccessful results",
        "Test the verification process"
    ],

    "validate": [
        "Define validation rules",
        "Implement validation checks",
        "Handle invalid input",
        "Test validation outcomes"
    ],

    "approve": [
        "Define approval conditions and permissions",
        "Implement the approval workflow",
        "Record the approval decision",
        "Verify the approval result"
    ],

    "reject": [
        "Define rejection conditions and permissions",
        "Implement the rejection workflow",
        "Record the rejection decision",
        "Verify the rejection result"
    ],

    "assign": [
        "Identify assignment rules and eligible targets",
        "Implement the assignment operation",
        "Save the assignment",
        "Verify the assigned relationship"
    ],

    "search": [
        "Identify searchable fields and conditions",
        "Implement the search operation",
        "Handle empty search results",
        "Verify search accuracy"
    ],

    "filter": [
        "Identify filtering fields and conditions",
        "Implement filtering logic",
        "Handle empty filtered results",
        "Verify filtering accuracy"
    ],

    "export": [
        "Define export format and required data",
        "Implement the export operation",
        "Validate the exported file",
        "Verify export results"
    ],

    "import": [
        "Define accepted import formats",
        "Implement the import operation",
        "Validate imported information",
        "Verify imported records"
    ],

    "process": [
        "Identify processing rules and input data",
        "Implement the processing operation",
        "Handle processing errors and exceptions",
        "Verify processing results"
    ]
}


# ---------------------------------------------------------
# 3. TEXT HELPERS
# ---------------------------------------------------------

def clean_text(text):
    """Remove unnecessary whitespace and punctuation."""

    if not isinstance(text, str):
        return ""

    return re.sub(r"\s+", " ", text).strip().rstrip(".")


def format_object(objects):
    """Convert extracted objects into readable text."""

    if not objects:
        return "the required information"

    if isinstance(objects, str):
        return clean_text(objects)

    return ", ".join(
        clean_text(str(item)) for item in objects if item
    )


def get_available_roles(project_config):
    """Read available project roles when configuration is supplied."""

    if not isinstance(project_config, dict):
        return None

    roles = project_config.get("roles")

    if isinstance(roles, list) and roles:
        return roles

    return None


def recommend_roles(action, context, project_config=None):
    """Recommend roles using action and business context."""

    action_roles = ACTION_ROLE_MAP.get(action, [])
    context_roles = CONTEXT_ROLE_MAP.get(context, [])

    combined = list(dict.fromkeys(action_roles + context_roles))

    if not combined:
        combined = CONTEXT_ROLE_MAP["general"].copy()

    available_roles = get_available_roles(project_config)

    if available_roles is not None:
        available_normalized = {
            str(role).lower(): role for role in available_roles
        }

        matched = [
            available_normalized[role.lower()]
            for role in combined
            if role.lower() in available_normalized
        ]

        return matched or available_roles[:2]

    return combined


def recommend_domain_roles(action, context, target, profile):
    """
    Recommend roles using configurable action-role mappings first.
    Use skill and alias matching as a fallback.

    Recommendations are not actual employee assignments.
    """

    configured_roles = profile.get("action_roles", {})
    available_roles = {
        role.get("name")
        for role in profile.get("roles", [])
        if isinstance(role, dict) and role.get("name")
    }

    # 1. Use the configured action-to-role mapping.
    action_key = str(action).lower().strip()
    mapped_roles = configured_roles.get(action_key, [])

    if isinstance(mapped_roles, str):
        mapped_roles = [mapped_roles]

    if isinstance(mapped_roles, list):
        valid_mapped_roles = [
            role for role in mapped_roles
            if role in available_roles
        ]

        if valid_mapped_roles:
            return list(dict.fromkeys(valid_mapped_roles))

    # 2. Fallback to skill and alias matching.
    search_text = f"{action} {context} {target}".lower()
    scored_roles = []

    for role in profile.get("roles", []):
        role_name = role.get("name", "")
        skills = role.get("skills", [])
        aliases = role.get("aliases", [])

        score = 0

        for skill in skills:
            skill = str(skill).lower().strip()
            if skill and skill in search_text:
                score += 2

        for alias in aliases:
            alias = str(alias).lower().strip()
            if alias and alias in search_text:
                score += 1

        if score > 0:
            scored_roles.append((score, role_name))

    scored_roles.sort(key=lambda item: (-item[0], item[1]))

    return [
        role_name for score, role_name in scored_roles
    ]


# ---------------------------------------------------------
# 4. ACCEPTANCE CRITERIA MAPPING
# ---------------------------------------------------------

def match_acceptance_criteria(action, objects, criteria):
    """
    Match acceptance criteria using action priority.

    If action matches exist, use only those matches.
    Otherwise, fall back to object matching.

    Keeps the existing list-of-strings output.
    """

    action_words = set(
        re.findall(r"[a-z]+", action.lower())
    )

    object_words = set(
        re.findall(r"[a-z]+", format_object(objects).lower())
    )

    action_matches = []
    object_matches = []

    for criterion in criteria:

        if isinstance(criterion, dict):
            criterion_text = criterion.get("description", "")
        elif isinstance(criterion, str):
            criterion_text = criterion
        else:
            continue

        criterion_text = clean_text(criterion_text)

        if not criterion_text:
            continue

        criterion_words = set(
            re.findall(r"[a-z]+", criterion_text.lower())
        )

        if action_words.intersection(criterion_words):
            action_matches.append(criterion_text)

        elif object_words.intersection(criterion_words):
            object_matches.append(criterion_text)

    return action_matches if action_matches else object_matches


def match_acceptance_criteria_records(action, objects, criteria):
    """
    Return matching acceptance-criteria records with their original IDs.

    These are suggestions only, not PM-confirmed traceability links.

    Action matching takes priority over object matching.
    """

    action_words = set(
        re.findall(r"[a-z]+", action.lower())
    )

    object_words = set(
        re.findall(r"[a-z]+", format_object(objects).lower())
    )

    action_matches = []
    object_matches = []

    for criterion in criteria:

        if not isinstance(criterion, dict):
            continue

        criterion_text = clean_text(
            criterion.get("description", "")
        )

        criterion_id = criterion.get("criterion_id")

        if not criterion_text or not criterion_id:
            continue

        criterion_words = set(
            re.findall(r"[a-z]+", criterion_text.lower())
        )

        record = {
            "criterion_id": criterion_id,
            "description": criterion_text
        }

        if action_words.intersection(criterion_words):
            action_matches.append(record)

        elif object_words.intersection(criterion_words):
            object_matches.append(record)

    return action_matches if action_matches else object_matches

# ---------------------------------------------------------
# 5. DYNAMIC SUBTASK GENERATION
# ---------------------------------------------------------

def recommend_subtask_roles(stage, target, domain_profile):
    """
    Recommend roles and skills using configurable domain-profile rules.

    Backward compatible with existing generic and healthcare rules.
    """

    empty_result = {
        "roles": [],
        "required_skills": [],
        "role_skills": [],
        "matched_rule_id": None,
        "explanation": [],
        "status": "requires_review"
    }

    if not isinstance(domain_profile, dict):
        return empty_result

    rules = domain_profile.get("subtask_role_rules", [])
    role_definitions = domain_profile.get("roles", [])

    if not isinstance(rules, list):
        rules = []

    if not isinstance(role_definitions, list):
        role_definitions = []

    role_map = {
        role["name"]: role
        for role in role_definitions
        if isinstance(role, dict) and role.get("name")
    }

    search_text = f"{stage or ''} {target or ''}".lower()

    matched_rules = []

    for index, rule in enumerate(rules):

        if not isinstance(rule, dict):
            continue

        keywords = rule.get("keywords", [])
        configured_roles = rule.get("roles", [])

        if isinstance(keywords, str):
            keywords = [keywords]

        if isinstance(configured_roles, str):
            configured_roles = [configured_roles]

        if not isinstance(keywords, list):
            continue

        if not isinstance(configured_roles, list):
            continue

        valid_roles = [
            role for role in configured_roles
            if isinstance(role, str) and role in role_map
        ]

        if not valid_roles:
            continue

        matched_keywords = []

        for keyword in keywords:

            keyword = str(keyword).lower().strip()

            if not keyword:
                continue

            pattern = (
                r"(?<!\w)"
                + re.escape(keyword)
                + r"(?!\w)"
            )

            if re.search(pattern, search_text):
                matched_keywords.append(keyword)

        if not matched_keywords:
            continue

        priority = rule.get("priority", 0)

        if not isinstance(priority, (int, float)):
            priority = 0

        matched_rules.append({
            "roles": valid_roles,
            "rule_id": rule.get(
                "rule_id", f"RULE_{index + 1}"
            ),
            "matched_keywords": matched_keywords,
            "priority": priority,
            "specificity": max(
                len(keyword) for keyword in matched_keywords
            ),
            "rule_index": index,
            "required_skills": rule.get(
                "required_skills", []
            ),
        })

    if not matched_rules:
        return empty_result

    # Select the highest-priority rule, then the most specific match.
    best_rule = max(
        matched_rules,
        key=lambda item: (
            item["priority"],
            item["specificity"],
            -item["rule_index"]
        )
    )

    required_skills = best_rule["required_skills"]

    if isinstance(required_skills, str):
        required_skills = [required_skills]

    if not isinstance(required_skills, list):
        required_skills = []

    required_skills = list(dict.fromkeys(
        str(skill).strip()
        for skill in required_skills
        if str(skill).strip()
    ))

    role_skills = []

    for role in best_rule["roles"]:
        configured_skills = role_map[role].get("skills", [])

        if isinstance(configured_skills, list):
            role_skills.extend(configured_skills)

    role_skills = list(dict.fromkeys(
        str(skill).strip()
        for skill in role_skills
        if str(skill).strip()
    ))

    explanation = [
        {
            "role": role,
            "rule_id": best_rule["rule_id"],
            "matched_keywords": best_rule["matched_keywords"],
            "priority": best_rule["priority"],
            "evidence": (
                "Recommended because the subtask matched "
                "the configured domain rule."
            )
        }
        for role in best_rule["roles"]
    ]

    return {
        "roles": best_rule["roles"],
        "required_skills": required_skills,
        "role_skills": role_skills,
        "matched_rule_id": best_rule["rule_id"],
        "explanation": explanation,
        "status": "recommended"
    }


def generate_subtasks(
    action,
    objects,
    parent_id,
    criteria,
    domain_profile=None
):
    """
    Generate subtasks using domain templates when available.
    Otherwise, use the existing ACTION_STAGES.
    """

    domain_templates = []

    if domain_profile:
        domain_templates = get_task_templates(
            action,
            domain_profile
        )

    # Use domain-specific templates first.
    # Preserve existing lifecycle stages as fallback.
    stages = domain_templates or ACTION_STAGES.get(
        action,
        [
            f"Identify the requirements for {action}",
            f"Implement the {action} operation",
            f"Handle errors and exceptional conditions for {action}",
            f"Verify the {action} operation"
        ]
    )

    target = format_object(objects)

    subtasks = []

    for index, stage in enumerate(stages, start=1):
        subtask_id = f"{parent_id}-S{index:02d}"

        # Recommend roles for this individual subtask.
        role_result = recommend_subtask_roles(
            stage,
            target,
            domain_profile
        )
        recommended_roles = role_result.get("roles", [])

        # Get role-related information from the recommendation result.
        required_skills = role_result.get("required_skills", [])
        role_skills = role_result.get("role_skills", [])

        subtasks.append({
            "subtask_id": subtask_id,
            "subtask_name": f"{stage} for {target}",
            "description": f"{stage} related to {target}.",
            "sequence": index,

            # Resource role recommendations
            "required_roles": recommended_roles,
            "recommended_roles": recommended_roles,
            "required_skills": required_skills,
            "role_skills": role_skills,

            "role_recommendation_status": role_result.get(
                "status", "needs_review"
            ),
            "role_recommendation_explanation": role_result.get(
                "explanation", ""
            ),

            # Dependencies
            "depends_on": (
                [f"{parent_id}-S{index - 1:02d}"]
                if index > 1 else []
            ),

            # Acceptance criteria
            "acceptance_criteria": (
                criteria if index == len(stages) else []
            ),

            # Duration estimation will populate this later.
            "estimated_effort_hours": None
        })

    return subtasks


# ---------------------------------------------------------
# 6. DYNAMIC PARENT TASK GENERATION
# ---------------------------------------------------------

def generate_dynamic_tasks(
    requirement,
    project_config=None,
    domain_id=None
):
    """
    Generate Agile parent tasks and subtasks from a requirement.

    Uses the existing V1-V9 analysis. Existing modules remain
    unchanged.
    """

    analysis = analyze_requirement_context(requirement)

    requirement_id = requirement.get(
        "requirement_id",
        "REQ-UNKNOWN"
    )

    # =========================================================
    # V17.1: LOAD DOMAIN CONFIGURATION
    # =========================================================
    if domain_id is None and isinstance(project_config, dict):
        domain_id = project_config.get("domain_id")

    domain_profile = None

    if domain_id:
        domain_profile = load_domain_profile(domain_id)

    description = clean_text(
        requirement.get("description", "")
    )

    acceptance_criteria = normalize_acceptance_criteria(
        requirement.get("acceptance_criteria", []),
        requirement_id
    )

    context_result = analysis["context_analysis"]

    primary_context = context_result["primary_context"]

    actions = analysis["action_analysis"]

    generated_tasks = []

    for index, action_info in enumerate(actions, start=1):

        original_action = action_info["action"]
        action = original_action

        # V17.1: Normalize action using selected domain.
        if domain_profile:
            resolved_action = resolve_action(
                original_action,
                domain_profile
            )

            if resolved_action:
                action = resolved_action

        objects = action_info.get("objects", [])

        target = format_object(objects)

        parent_id = f"{requirement_id}-T{index:03d}"

        task_name = (
            f"{action.capitalize()} {target}"
        )

        matched_criteria = match_acceptance_criteria(
            action,
            objects,
            acceptance_criteria
        )
        matched_criteria_records = match_acceptance_criteria_records(
            action,
            objects,
            acceptance_criteria
        )
        suggested_criteria_ids = [
            item["criterion_id"]
            for item in matched_criteria_records
        ]

        if domain_profile:
            roles = recommend_domain_roles(
                action,
                primary_context,
                target,
                domain_profile
            )
        else:
            roles = recommend_roles(
                action,
                primary_context,
                project_config
            )

        subtasks = generate_subtasks(
            action,
            objects,
            parent_id,
            matched_criteria,
            domain_profile
        )

        generated_tasks.append({
            "task_id": parent_id,
            "requirement_id": requirement_id,
            "task_name": task_name,
            "description": (
                f"Implement the requirement to {action} {target}."
            ),
            "source_action": original_action,
            "original_action": original_action,
            "canonical_action": action,
            "domain_id": (
                domain_profile["domain_id"]
                if domain_profile else "legacy_default"
            ),
            "objects": objects,
            "business_context": primary_context,
            "all_contexts": context_result["all_contexts"],
            "required_roles": roles,
            "priority": requirement.get("priority", "Medium"),
            "status": "To Do",
            "acceptance_criteria": matched_criteria,
            "suggested_acceptance_criteria_ids": suggested_criteria_ids,
            "subtasks": subtasks
        })

    # Requirements written as constraints or outcomes sometimes contain no
    # action that the parser recognizes. Keep those requirements actionable
    # instead of returning an empty task list to the project workflow.
    if not generated_tasks:
        target = "required behavior"
        parent_id = f"{requirement_id}-T001"
        criteria = [item.get("description", "") for item in acceptance_criteria]
        subtasks = generate_subtasks(
            "implement",
            [target],
            parent_id,
            [criterion for criterion in criteria if criterion],
            domain_profile,
        )
        generated_tasks.append({
            "task_id": parent_id,
            "requirement_id": requirement_id,
            "task_name": f"Implement {target}",
            "description": f"Implement and verify the required behavior: {description}",
            "source_action": "implement",
            "original_action": "implement",
            "canonical_action": "implement",
            "domain_id": domain_profile["domain_id"] if domain_profile else "legacy_default",
            "objects": [target],
            "business_context": primary_context,
            "all_contexts": context_result["all_contexts"],
            "required_roles": recommend_roles("implement", primary_context, project_config),
            "priority": requirement.get("priority", "Medium"),
            "status": "To Do",
            "acceptance_criteria": criteria,
            "suggested_acceptance_criteria_ids": [],
            "subtasks": subtasks,
        })

    criteria_mapping = map_acceptance_criteria(
        requirement_id,
        generated_tasks,
        acceptance_criteria
    )
    v12_result = decompose_acceptance_criteria(
        requirement_id,
        generated_tasks,
        acceptance_criteria
    )
    v13_result = analyze_acceptance_criteria_coverage(
        requirement_id,
        generated_tasks,
        acceptance_criteria
    )

    # =========================================================
    # V16: UNIVERSAL TASK QUALITY EVALUATION
    # =========================================================
    v16_quality_result = evaluate_task_quality(
        tasks=generated_tasks
    )

    return {
        "requirement_id": requirement_id,
        "requirement_description": description,
        "classification": analysis["classification"],
        "context_analysis": context_result,
        "generated_task_count": len(generated_tasks),
        "generated_tasks": generated_tasks,
        "acceptance_criteria_traceability": criteria_mapping,
        "acceptance_criteria_decomposition": v12_result,
        "acceptance_criteria_coverage_analysis": v13_result,
        "domain_configuration": (
            {
                "domain_id": domain_profile["domain_id"],
                "domain_name": domain_profile["domain_name"],
                "available_roles": get_available_roles(domain_profile)
            }
            if domain_profile else None
        ),
        "task_quality_evaluation": v16_quality_result,
        "generation_method": "hybrid_rule_based_dynamic_generation",
        "analysis_status": "completed" if generated_tasks else "needs_review"
    }
