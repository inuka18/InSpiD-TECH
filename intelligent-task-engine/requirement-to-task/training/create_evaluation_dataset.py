import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import csv
import os

requirements = {
    "functional": [
        ("The system shall allow employees to submit leave requests.", "easy"),
        ("Managers must approve or reject submitted leave requests.", "easy"),
        ("Users shall download their monthly activity reports.", "easy"),
        ("The application shall allow customers to update delivery addresses.", "easy"),
        ("Administrators must deactivate expired user accounts.", "easy"),
        ("The system shall calculate the total price of an order.", "medium"),
        ("Customers shall track the delivery status of their purchases.", "medium"),
        ("The platform must generate invoices after successful payments.", "medium"),
        ("Employees shall view their assigned work schedules.", "easy"),
        ("The system shall notify users when a new task is assigned.", "medium"),
        ("Users must be able to filter products by category and price.", "medium"),
        ("The application shall maintain a history of employee attendance.", "medium"),
        ("Customers shall cancel orders before shipment processing begins.", "medium"),
        ("The system shall generate a summary of completed transactions.", "medium"),
        ("Supervisors must assign available employees to work shifts.", "medium"),
        ("The platform shall automatically calculate employee overtime.", "medium"),
        ("Users shall export selected records as PDF documents.", "easy"),
        ("The system must maintain separate dashboards for different user roles.", "medium"),
        ("Customers shall submit product reviews after completing purchases.", "easy"),
        ("The application shall maintain a searchable history of support requests.", "medium"),
    ],

    "security": [
        ("The application shall encrypt confidential files before storage.", "easy"),
        ("Users must verify their identity before changing account credentials.", "medium"),
        ("The system shall automatically lock accounts after repeated failed login attempts.", "medium"),
        ("Administrators must have permission to revoke active user sessions.", "medium"),
        ("Sensitive customer information must not appear in application logs.", "medium"),
        ("The platform shall enforce password complexity requirements.", "easy"),
        ("All administrative operations must be recorded for security auditing.", "medium"),
        ("The system shall prevent unauthorized access to restricted documents.", "easy"),
        ("Access tokens must expire after a configurable period.", "medium"),
        ("The application shall encrypt data transmitted between services.", "easy"),
        ("Users must confirm their email address before activating an account.", "easy"),
        ("The platform shall restrict access based on assigned permissions.", "medium"),
        ("The system must detect suspicious login activity.", "medium"),
        ("Database credentials shall be stored outside application source code.", "medium"),
        ("The application shall invalidate password reset links after use.", "medium"),
        ("Administrators must review privileged account access periodically.", "medium"),
        ("The system shall prevent users from viewing another customer's private records.", "easy"),
        ("Security-sensitive configuration changes must require administrator approval.", "hard"),
        ("The platform shall protect stored payment information from unauthorized disclosure.", "medium"),
        ("The system must maintain an audit trail of changes to access permissions.", "hard"),
    ],

    "performance": [
        ("Search results shall appear within one second under normal operating conditions.", "easy"),
        ("The application must process at least 500 transactions per minute.", "medium"),
        ("Dashboard charts shall render within three seconds for typical datasets.", "medium"),
        ("The API must respond to standard requests within 300 milliseconds.", "medium"),
        ("The platform shall support 2000 concurrent active sessions.", "medium"),
        ("Large reports must be generated within ten seconds.", "easy"),
        ("The search service must handle 100 requests per second.", "medium"),
        ("The application shall minimize database query execution time.", "easy"),
        ("Image uploads must complete within five seconds for files up to 5 MB.", "medium"),
        ("The system must maintain consistent response times during peak traffic.", "hard"),
        ("The application shall display the home page within two seconds on a standard connection.", "easy"),
        ("Bulk data imports must process 10000 records within one minute.", "medium"),
        ("The platform shall support 500 simultaneous report requests.", "medium"),
        ("Background processing must not noticeably delay user interactions.", "medium"),
        ("The API gateway shall handle sudden increases in request volume.", "hard"),
        ("The system must complete routine database queries within 200 milliseconds.", "medium"),
        ("Product filtering shall return results within one second.", "easy"),
        ("The application must maintain acceptable response times with one million stored records.", "hard"),
        ("The reporting module shall export a 100-page report within fifteen seconds.", "medium"),
        ("The system shall process queued transactions without unnecessary delays.", "medium"),
    ],

    "availability": [
        ("The service shall remain operational throughout scheduled business hours.", "easy"),
        ("The application must automatically restart after an unexpected process failure.", "medium"),
        ("The platform shall provide 99.95 percent monthly service availability.", "easy"),
        ("The system must restore service within ten minutes after a server outage.", "medium"),
        ("Critical services shall continue operating if one application server becomes unavailable.", "hard"),
        ("The application must monitor service health continuously.", "easy"),
        ("The system shall switch to a backup server when the primary server fails.", "medium"),
        ("Scheduled maintenance must be announced before service interruption.", "easy"),
        ("The platform must recover interrupted transactions after an unexpected shutdown.", "medium"),
        ("The service shall maintain availability during individual server failures.", "medium"),
        ("The system must restore access after a temporary network interruption.", "easy"),
        ("Database replicas shall support recovery when the primary database becomes unavailable.", "hard"),
        ("The application shall notify administrators when a critical service stops responding.", "medium"),
        ("The platform must preserve queued jobs during temporary service outages.", "medium"),
        ("Disaster recovery procedures shall restore essential operations within the agreed recovery time.", "hard"),
        ("The system shall automatically reconnect to dependent services after connectivity is restored.", "medium"),
        ("The application must provide a maintenance mode during planned upgrades.", "easy"),
        ("Critical user operations shall remain available during non-critical component failures.", "hard"),
        ("The platform shall monitor uptime and record service interruptions.", "easy"),
        ("The service must recover without losing confirmed customer transactions.", "hard"),
    ],

    "usability": [
        ("New users shall be able to complete registration without external assistance.", "easy"),
        ("The interface must provide clear messages when form validation fails.", "easy"),
        ("Users shall navigate between major sections using a consistent menu.", "easy"),
        ("The application shall provide keyboard access to all primary functions.", "medium"),
        ("Form labels must clearly describe the information users need to enter.", "easy"),
        ("The platform shall display helpful instructions during account setup.", "easy"),
        ("Users must be able to increase text size without losing page content.", "medium"),
        ("The interface shall maintain consistent button placement across pages.", "medium"),
        ("The application must provide alternative text for meaningful images.", "medium"),
        ("Users shall complete the checkout process with a minimal number of steps.", "medium"),
        ("Error messages shall explain how users can correct invalid information.", "easy"),
        ("The system must support screen magnification without hiding important controls.", "medium"),
        ("The dashboard shall organize information using clearly named sections.", "easy"),
        ("Users shall receive visual confirmation after successfully saving changes.", "easy"),
        ("The application shall provide accessible color contrast for text and controls.", "medium"),
        ("Navigation elements must remain understandable on mobile devices.", "medium"),
        ("The system shall preserve entered form information when validation fails.", "medium"),
        ("Help information shall be available from relevant application screens.", "easy"),
        ("The interface shall support common accessibility keyboard navigation patterns.", "medium"),
        ("Users must be able to identify required form fields before submitting a form.", "easy"),
    ],

    "integration": [
        ("The application shall exchange customer records with an external CRM platform.", "medium"),
        ("The payment module must communicate with the bank payment gateway.", "easy"),
        ("The system shall import employee details from the organization's HR platform.", "medium"),
        ("The application must synchronize inventory changes with the warehouse service.", "medium"),
        ("The platform shall send order information to an external shipping provider.", "medium"),
        ("The API shall support data exchange using JSON format.", "easy"),
        ("The system must receive delivery status updates from a third-party logistics API.", "medium"),
        ("The application shall authenticate requests to external services using API credentials.", "medium"),
        ("The platform shall exchange financial information with an accounting system.", "medium"),
        ("The system must handle unavailable responses from an external payment service.", "hard"),
        ("The application shall connect to an organization's existing identity provider.", "medium"),
        ("The platform must synchronize calendar events with an external calendar service.", "medium"),
        ("The system shall publish completed order events to a message broker.", "medium"),
        ("The application must retrieve exchange rates from a third-party data provider.", "easy"),
        ("The service shall validate incoming webhook notifications before processing them.", "medium"),
        ("The platform shall transfer approved employee records to a payroll system.", "medium"),
        ("The application must support secure communication with external REST APIs.", "easy"),
        ("The system shall exchange customer support tickets with an external service desk.", "medium"),
        ("The integration module must retry failed requests according to a configured policy.", "hard"),
        ("The platform shall synchronize product information across connected sales channels.", "hard"),
    ],

    "data": [
        ("The system shall store employee contact details in a persistent database.", "easy"),
        ("Customer records must include a unique identification number.", "easy"),
        ("The application shall maintain timestamps for record creation and modification.", "medium"),
        ("The platform must retain transaction records for seven years.", "medium"),
        ("The system shall create daily backups of customer information.", "easy"),
        ("The application must prevent duplicate employee identification numbers.", "medium"),
        ("Deleted records shall be retained in an archive for the configured retention period.", "medium"),
        ("The database shall enforce referential integrity between orders and customers.", "medium"),
        ("The system must validate uploaded spreadsheet data before importing records.", "medium"),
        ("The platform shall support restoration of database backups.", "medium"),
        ("The application shall maintain version history for important business records.", "medium"),
        ("Customer addresses must be stored using standardized postal fields.", "easy"),
        ("The system shall identify incomplete records during data validation.", "medium"),
        ("The platform must preserve historical transaction information during data migration.", "hard"),
        ("The database shall assign a unique identifier to every newly created invoice.", "easy"),
        ("The application shall export stored records in CSV format.", "easy"),
        ("The system must maintain data consistency when multiple users update the same record.", "hard"),
        ("Archived records shall remain searchable by authorized administrators.", "medium"),
        ("The platform shall remove expired temporary records according to retention rules.", "medium"),
        ("The system must detect invalid date and currency values before saving financial records.", "medium"),
    ]
}


def create_dataset():
    os.makedirs("data", exist_ok=True)

    output_path = "requirement-to-task/datasets/requirement_classification_evaluation.csv"

    rows = []
    counter = 1

    for category, examples in requirements.items():
        for requirement, difficulty in examples:
            rows.append({
                "requirement_id": f"EVAL-{counter:03d}",
                "requirement": requirement,
                "actual_category": category,
                "difficulty": difficulty
            })
            counter += 1

    with open(output_path, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=[
                "requirement_id",
                "requirement",
                "actual_category",
                "difficulty"
            ]
        )
        writer.writeheader()
        writer.writerows(rows)

    print("Evaluation dataset created successfully.")
    print("Total records:", len(rows))
    print("Categories:", len(requirements))
    print("Output:", output_path)


if __name__ == "__main__":
    create_dataset()
