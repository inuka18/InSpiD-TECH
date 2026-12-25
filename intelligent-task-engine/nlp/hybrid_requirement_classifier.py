
from nlp.requirement_classifier_ml import RequirementClassifierML
from nlp.requirement_classifier import classify_requirement
from nlp.requirement_nlp_analyzer import analyze_requirement_evidence


class HybridRequirementClassifier:

    def __init__(self):
        self.ml_classifier = RequirementClassifierML()
        self.ml_classifier.load()

    def classify(self, requirement):

        if not isinstance(requirement, str) or not requirement.strip():
            raise ValueError("Requirement text cannot be empty.")

        # 1. ML prediction
        ml_result = self.ml_classifier.predict(requirement)

        ml_category = ml_result["category"]
        confidence = ml_result["confidence"]

        # 2. Rule-based classification
        rule_result = classify_requirement(requirement)

        rule_category = rule_result["category"]
        rule_scores = rule_result["scores"]

        # 3. NLP evidence extraction
        nlp_result = analyze_requirement_evidence(requirement)

        evidence = nlp_result["category_evidence"]

        # Identify the strongest NLP evidence category.
        nlp_scores = {
            category: details["match_count"]
            for category, details in evidence.items()
        }

        nlp_category = (
            max(nlp_scores, key=nlp_scores.get)
            if any(nlp_scores.values())
            else "generic"
        )

        # 4. Combine evidence from all three components.
        combined_scores = {
            category: 0.0
            for category in nlp_scores
        }

        # ML receives the main prediction weight.
        if ml_category in combined_scores:
            combined_scores[ml_category] += 2.0 + confidence

        # Rule-based evidence.
        for category, score in rule_scores.items():
            if category in combined_scores:
                combined_scores[category] += score * 0.75

        # NLP evidence.
        for category, score in nlp_scores.items():
            combined_scores[category] += score * 0.75

        # Functional actions should not automatically
        # override stronger non-functional evidence.
        non_functional_categories = [
            "security",
            "performance",
            "availability",
            "usability",
            "integration",
            "data"
        ]

        has_non_functional_evidence = any(
            nlp_scores[category] > 0
            or rule_scores.get(category, 0) > 0
            for category in non_functional_categories
        )

        if has_non_functional_evidence:
            combined_scores["functional"] *= 0.5

        # 5. Determine the combined prediction.
        suggested_category = max(
            combined_scores,
            key=combined_scores.get
        )

        sorted_scores = sorted(
            combined_scores.values(),
            reverse=True
        )

        score_margin = (
            sorted_scores[0] - sorted_scores[1]
            if len(sorted_scores) > 1
            else sorted_scores[0]
        )

        # 6. Compare component predictions.
        rule_has_match = rule_category != "generic"

        if not rule_has_match:
            agreement_status = "no_rule_match"
        elif ml_category == rule_category:
            agreement_status = "agreement"
        else:
            agreement_status = "conflict"

        component_predictions = [
            ml_category,
            nlp_category,
            rule_category
        ]

        valid_predictions = [
            category for category in component_predictions
            if category != "generic"
        ]

        agreement_count = sum(
            1 for category in valid_predictions
            if category == suggested_category
        )

        # 7. Human-review decision.
        all_three_agree = (
            ml_category == nlp_category == rule_category
            and rule_category != "generic"
        )

        if all_three_agree:
            if confidence >= 0.80:
                review_status = "accepted"
            elif confidence >= 0.60:
                review_status = "accepted_with_warning"
            else:
                review_status = "human_review_required"

        elif confidence < 0.60:
            review_status = "human_review_required"

        elif agreement_count >= 2 and score_margin >= 1.0:
            review_status = "accepted_with_warning"

        else:
            review_status = "human_review_required"

        final_category = suggested_category

        return {
            "requirement": requirement,

            "ml_category": ml_category,
            "ml_confidence": confidence,

            "nlp_category": nlp_category,
            "nlp_actions": nlp_result["actions"],
            "nlp_noun_phrases": nlp_result["noun_phrases"],
            "nlp_evidence": evidence,

            "rule_category": rule_category,
            "rule_scores": rule_scores,

            "combined_scores": combined_scores,
            "suggested_category": suggested_category,
            "final_category": final_category,

            "agreement_status": agreement_status,
            "agreement_count": agreement_count,
            "review_status": review_status,

            "method": "Hybrid ML + spaCy NLP + Rule-Based"
        }
