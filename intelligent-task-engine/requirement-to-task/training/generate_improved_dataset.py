import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import os
import random
import pandas as pd

random.seed(42)

REQUIREMENTS_PER_CATEGORY = 2000

CATEGORY_OBJECTS = {
    "security": [
        "customer personal information",
        "employee personal information",
        "financial records",
        "medical records",
        "payment details",
        "bank account details",
        "customer passwords",
        "administrator passwords",
        "authentication tokens",
        "password reset tokens",
        "API access keys",
        "session identifiers",
        "user login sessions",
        "administrator accounts",
        "customer accounts",
        "employee accounts",
        "confidential documents",
        "sensitive attachments",
        "transaction records",
        "customer credentials",
        "security audit logs",
        "access history records",
        "user permission settings",
        "system access policies",
        "encryption keys",
        "identity verification records",
        "authentication requests",
        "privileged user accounts",
        "security certificates",
        "personal health information"
    ],

    "performance": [
        "search requests", "database queries",
        "user login requests", "report generation requests",
        "payment transactions", "file uploads",
        "dashboard loading operations", "API requests",
        "data retrieval operations", "batch processing jobs",
        "customer searches", "order submissions",
        "concurrent user requests", "image uploads",
        "record filtering operations"
    ],

    "availability": [
        "web application", "payment service",
        "authentication service", "database service",
        "customer portal", "booking service",
        "notification service", "file storage service",
        "reporting service", "online transaction service",
        "backup service", "monitoring service",
        "application server", "API service",
        "cloud hosting service"
    ],

    "data": [
        "customer records", "employee records",
        "transaction records", "product information",
        "order details", "payment records",
        "appointment records", "audit logs",
        "inventory records", "user profiles",
        "booking information", "financial data",
        "medical records", "historical records",
        "document metadata"
    ],

    "usability": [
        "navigation menu", "registration form",
        "login page", "dashboard interface",
        "search interface", "checkout form",
        "error messages", "input fields",
        "reporting dashboard", "mobile interface",
        "user profile page", "notification panel",
        "accessibility controls", "help section",
        "application settings page"
    ],

    "integration": [
        "customer records", "payment transactions",
        "inventory information", "booking details",
        "employee information", "order records",
        "shipping details", "invoice data",
        "authentication requests", "product information",
        "appointment details", "financial transactions",
        "supplier information", "external API messages",
        "delivery status updates"
    ],

    "functional": [
        "user registration", "account management",
        "order processing", "report generation",
        "appointment scheduling", "payment processing",
        "inventory management", "customer management",
        "booking management", "employee management",
        "password reset", "notification delivery",
        "document upload", "record searching",
        "product management"
    ]
}

ACTORS = [
    "administrators", "customers", "employees", "managers",
    "auditors", "support agents", "registered users",
    "system operators", "external partners", "supervisors"
]

TIME_LIMITS = [
    "one second", "two seconds", "three seconds",
    "five seconds", "ten seconds"
]

NUMBERS = [2, 3, 5, 10, 20, 50, 100, 500, 1000]

PERCENTAGES = ["99.9%", "99.95%", "99.99%"]

DOMAINS = [
    "banking", "healthcare", "education", "retail",
    "logistics", "insurance", "human resources",
    "e-commerce", "hospitality", "project management"
]

MODAL_VERBS = ["shall", "must", "should"]


TEMPLATES = {

    "security": [
        # Encryption
        "The system {modal} encrypt {object} before storing the information.",
        "The application {modal} use strong encryption when transmitting {object}.",
        "The platform {modal} protect stored {object} using encryption.",

        # Authentication
        "The system {modal} require multi-factor authentication for {object}.",
        "The application {modal} verify user identity before granting access to {object}.",
        "The platform {modal} validate authentication credentials before allowing access.",

        # Access control
        "The system {modal} restrict access to {object} to authorized users.",
        "The application {modal} enforce role-based access control for {object}.",
        "The platform {modal} revoke access to {object} when a user account is disabled.",

        # Audit and monitoring
        "The system {modal} record access attempts involving {object}.",
        "The application {modal} maintain audit logs for changes to {object}.",
        "The platform {modal} alert administrators about unauthorized access to {object}.",

        # Session and password protection
        "The system {modal} expire inactive sessions associated with {object}.",
        "The application {modal} prevent repeated failed login attempts for {object}.",
        "The platform {modal} securely store and protect {object}."
    ],

    "performance": [
        "The system {modal} process {object} within {time_limit}.",
        "The application {modal} return results for {object} within {time_limit}.",
        "The platform {modal} complete {object} within {time_limit} under normal load.",
        "The system {modal} support at least {number} concurrent {object}.",
        "The application {modal} maintain response times below {time_limit} for {object}.",
        "The platform {modal} complete {object} without exceeding {time_limit}.",
        "The system {modal} process {object} while maintaining the required response time.",
        "The application {modal} handle {number} simultaneous {object} without performance degradation.",
        "The platform {modal} load {object} within {time_limit} under peak load.",
        "The system {modal} maintain consistent processing times for {object}."
    ],

    "availability": [
        "The system {modal} maintain {percentage} availability for the {object}.",
        "The application {modal} restore the {object} within {time_limit} after a failure.",
        "The platform {modal} automatically restart the {object} after an unexpected shutdown.",
        "The system {modal} switch to a backup {object} when the primary service fails.",
        "The application {modal} monitor the operational status of the {object}.",
        "The platform {modal} notify administrators when the {object} becomes unavailable.",
        "The system {modal} maintain access to the {object} during server failures.",
        "The application {modal} recover the {object} after a network interruption.",
        "The platform {modal} support continuous operation of the {object}.",
        "The system {modal} restore the {object} within {time_limit} after a service interruption."
    ],

    "data": [
        "The system {modal} store {object} in the database.",
        "The application {modal} maintain accurate records of {object}.",
        "The platform {modal} assign a unique identifier to each {object}.",
        "The system {modal} validate {object} before saving them.",
        "The application {modal} retain {object} for at least {number} years.",
        "The platform {modal} maintain historical versions of {object}.",
        "The system {modal} support retrieval of archived {object}.",
        "The application {modal} prevent duplicate entries in {object}.",
        "The platform {modal} update {object} when authorized changes are submitted.",
        "The system {modal} preserve {object} during database migration."
    ],

    "functional": [
        "The system {modal} allow users to perform {object}.",
        "The application {modal} provide a feature for {object}.",
        "The platform {modal} enable authorized users to manage {object}.",
        "The system {modal} generate {object} when requested by users.",
        "The application {modal} allow users to create and update {object}.",
        "The platform {modal} notify users after completing {object}.",
        "The system {modal} support searching and filtering of {object}.",
        "The application {modal} validate user input before completing {object}.",
        "The platform {modal} allow administrators to approve {object}.",
        "The system {modal} generate a confirmation after completing {object}."
    ],

    "integration": [
        "The system {modal} exchange {object} with the external system through an API.",
        "The application {modal} retrieve {object} from the external system.",
        "The platform {modal} transmit {object} to the connected payment gateway.",
        "The system {modal} synchronize {object} with the external service.",
        "The application {modal} import {object} from the connected system.",
        "The platform {modal} export {object} to the external application.",
        "The system {modal} receive updates about {object} through a REST API.",
        "The application {modal} send {object} to the third-party service.",
        "The platform {modal} exchange {object} using a secure API connection.",
        "The system {modal} synchronize changes to {object} between connected systems."
    ],

    "usability": [
        "The interface {modal} display the {object} using a consistent layout.",
        "The application {modal} provide clear instructions on the {object}.",
        "Users {modal} access the {object} through the main navigation menu.",
        "The interface {modal} display clear error messages when users interact with the {object}.",
        "The application {modal} provide accessible controls for the {object}.",
        "Users {modal} complete the {object} using a clearly organized interface.",
        "The interface {modal} provide visual feedback when users interact with the {object}.",
        "The application {modal} maintain a consistent design across the {object}.",
        "Users {modal} navigate the {object} without unnecessary steps.",
        "The interface {modal} provide contextual help for the {object}."
    ]
}


def generate_requirement(category):
    template = random.choice(TEMPLATES[category])

    return template.format(
        modal=random.choice(MODAL_VERBS),
        object=random.choice(CATEGORY_OBJECTS[category]),
        time_limit=random.choice(TIME_LIMITS),
        percentage=random.choice(PERCENTAGES),
        number=random.choice([10, 25, 50, 100, 250, 500])
    )


def generate_category_records(category):
    requirements = set()

    # Generate combinations with controlled variations
    for template in TEMPLATES[category]:
        for obj in CATEGORY_OBJECTS[category]:
            for modal in MODAL_VERBS:
                for time_limit in TIME_LIMITS:
                    for percentage in PERCENTAGES:
                        for number in [10, 25, 50, 100, 250, 500]:
                            requirement = template.format(
                                modal=modal,
                                object=obj,
                                time_limit=time_limit,
                                percentage=percentage,
                                number=number
                            )

                            requirements.add(requirement)

    requirements = list(requirements)
    random.shuffle(requirements)

    if len(requirements) < REQUIREMENTS_PER_CATEGORY:
        print(
            f"Warning: {category} has only "
            f"{len(requirements)} unique requirements."
        )

    selected = requirements[:REQUIREMENTS_PER_CATEGORY]

    return [
        {
            "requirement": requirement,
            "category": category
        }
        for requirement in selected
    ]


def main():

    records = []

    for category in TEMPLATES:

        print(f"Generating {category} requirements...")

        category_records = generate_category_records(category)

        records.extend(category_records)

        print(
            f"Generated: {len(category_records)} unique requirements"
        )

    dataset = pd.DataFrame(records)

    expected_total = REQUIREMENTS_PER_CATEGORY * len(TEMPLATES)
    if len(dataset) != expected_total:
        raise ValueError(
            f"Expected {expected_total} records, "
            f"but generated {len(dataset)}."
        )

    dataset = dataset.sample(
        frac=1,
        random_state=42
    ).reset_index(drop=True)

    duplicate_count = dataset["requirement"].duplicated().sum()

    if duplicate_count != 0:
        raise ValueError("Duplicate requirements detected.")

    os.makedirs("data", exist_ok=True)

    output_path = "requirement-to-task/datasets/Software_Requirement_Agile_Improved.csv"

    dataset.to_csv(
        output_path,
        sep="\t",
        index=False
    )

    print("\nIMPROVED DATASET GENERATED")
    print("=" * 45)

    print("Total records:", len(dataset))
    print("Duplicate requirements:", duplicate_count)

    print("\nCategory distribution:")
    print(dataset["category"].value_counts().sort_index())

    print("\nSaved to:", output_path)


if __name__ == "__main__":
    print("\nSECURITY COMBINATION TEST")
    test_records = generate_category_records("security")
    print("Unique security requirements:", len(test_records))
    for item in test_records[:20]:
        print("-", item["requirement"])
