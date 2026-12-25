
from nlp.domain_configuration_v17 import (
    load_domain_profile,
    get_domain_configuration,
    resolve_action,
    get_available_roles,
    get_task_templates
)


# Load healthcare profile
profile = load_domain_profile("healthcare")

print("\nDOMAIN:")
print(profile["domain_name"])

print("\nAVAILABLE ROLES:")
print(get_available_roles(profile))

print("\nACTION MAPPING:")
print(
    resolve_action("register", profile)
)

print("\nTASK TEMPLATES:")
print(
    get_task_templates("create", profile)
)

print("\nCOMPLETE CONFIGURATION:")
print(
    get_domain_configuration("healthcare")
)
