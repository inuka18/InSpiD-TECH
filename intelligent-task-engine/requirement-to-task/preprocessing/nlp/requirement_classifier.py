
import re


# Main requirement categories.
# These patterns are designed for a broad range of software projects.

CATEGORY_PATTERNS = {
    "security": [
        r"\b(encrypt|encryption|decrypt|secure|security|"
        r"unauthorized|permission|access control|"
        r"data protection|privacy|vulnerability)\b",
        r"\b(securely store|protect sensitive|"
        r"multi.factor authentication)\b"
    ],

    "performance": [
        r"\b(performance|response time|response within|"
        r"processing time|latency|throughput|load time)\b",
        r"\b(within\s+\d+\s*(milliseconds?|ms|seconds?|secs?|minutes?))\b",
        r"\b(quickly|fast|efficiently|optimization|scalability)\b"
    ],

    "availability": [
        r"\b(availability|available|uptime|downtime|"
        r"reliability|fault tolerance|disaster recovery)\b",
        r"\b(99(\.\d+)?\s*%|24/7|high availability)\b"
    ],

    "usability": [
        r"\b(usability|user friendly|easy to use|"
        r"accessible|accessibility|responsive design|"
        r"navigation|user experience)\b"
    ],

    "integration": [
        r"\b(integrate|integration|third.party|"
        r"payment gateway|external service|"
        r"api connection|connect to|synchronize|sync with)\b"
    ],

    "data": [
        r"\b(database|data storage|data migration|"
        r"data validation|data integrity|data consistency|"
        r"backup|restore|record management)\b"
    ],

    "functional": [
        r"\b(create|add|view|read|update|edit|delete|"
        r"manage|maintain|upload|download|send|receive|"
        r"generate|calculate|display|search|filter|"
        r"approve|reject|assign|track|monitor|process|"
        r"book|schedule|submit|register|retrieve|export|import)\b"
    ]
}


# Functional subcategories.
# These provide additional information without replacing
# the main requirement category.


SUBCATEGORY_PATTERNS = {
    "authentication": (
        r"\b(login|log in|sign in|sign up|register|"
        r"password|authentication|verification|reset password)\b"
    ),

    "reporting": (
        r"\b(report|reports|reporting|dashboard|dashboards|"
        r"export|exports|pdf|analytics|summary|summaries|download)\b"
    ),

    "crud": (
        r"\b(create|add|view|read|update|edit|delete|manage)\b"
    )
}


def calculate_category_scores(text):
    """Calculate keyword-based scores for each category."""

    text = text.lower()

    scores = {}

    for category, patterns in CATEGORY_PATTERNS.items():

        score = 0

        for pattern in patterns:
            matches = re.findall(pattern, text)

            score += len(matches)

        scores[category] = score

    return scores


def classify_requirement(text):
    """
    Classify a software requirement.

    Returns:
        category:
            Main predicted category.

        scores:
            Keyword-based category scores.

        matched_categories:
            All categories with matching patterns.

        subcategory:
            Optional functional subcategory.
    """

    if not isinstance(text, str) or not text.strip():
        raise ValueError("Requirement text cannot be empty.")

    scores = calculate_category_scores(text)

    matched_categories = [
        category
        for category, score in scores.items()
        if score > 0
    ]

    # Select the category with the highest score.
    best_category = max(
        scores,
        key=scores.get
    )

    if scores[best_category] == 0:
        best_category = "generic"

    # Identify additional functional subcategory.
    subcategory = None

    for name, pattern in SUBCATEGORY_PATTERNS.items():

        if re.search(pattern, text, re.IGNORECASE):
            subcategory = name
            break

    return {
        "category": best_category,
        "scores": scores,
        "matched_categories": matched_categories,
        "subcategory": subcategory
    }
