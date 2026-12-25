
from nlp.preprocessing import analyze_requirement


CATEGORY_EVIDENCE = {
    "security": {
        "keywords": [
            "unauthorized", "password", "authentication",
            "authorization", "permission", "encrypt",
            "access control", "secure", "privacy",
            "confidential", "attack", "vulnerability"
        ]
    },

    "performance": {
        "keywords": [
            "response time", "seconds", "milliseconds",
            "throughput", "concurrent", "simultaneous",
            "processing time", "latency", "load time",
            "request volume", "execution time"
        ]
    },

    "availability": {
        "keywords": [
            "recovery", "restart", "backup server",
            "failover", "failure", "downtime",
            "uptime", "restore", "interruption",
            "fault tolerance", "service continuity"
        ]
    },

    "usability": {
        "keywords": [
            "user friendly", "easy to use",
            "navigation", "accessibility",
            "screen reader", "interface",
            "instructions", "visual confirmation",
            "menu", "learnability"
        ]
    },

    "integration": {
        "keywords": [
            "api", "external system", "third-party",
            "synchronize", "webhook", "message broker",
            "gateway", "exchange data", "integration"
        ]
    },

    "data": {
        "keywords": [
            "database", "data storage", "data migration",
            "data retention", "records", "data integrity",
            "backup data", "retrieve data",
            "unique identifier", "data validation"
        ]
    },

    "functional": {
        "keywords": [
            "create", "register", "generate",
            "submit", "approve", "reject",
            "notify", "send", "display",
            "track", "manage", "calculate"
        ]
    }
}


def analyze_requirement_evidence(requirement):

    nlp_result = analyze_requirement(requirement)

    text = requirement.lower()

    evidence = {}

    for category, config in CATEGORY_EVIDENCE.items():

        matched_keywords = [
            keyword
            for keyword in config["keywords"]
            if keyword in text
        ]

        evidence[category] = {
            "matched_keywords": matched_keywords,
            "match_count": len(matched_keywords)
        }

    return {
        "requirement": requirement,
        "actions": nlp_result["actions"],
        "noun_phrases": nlp_result["noun_phrases"],
        "sentences": nlp_result["sentences"],
        "category_evidence": evidence
    }
