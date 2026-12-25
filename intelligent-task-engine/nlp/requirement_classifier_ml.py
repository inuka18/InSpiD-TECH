
import os
import joblib
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.metrics import classification_report


class RequirementClassifierML:

    DEFAULT_MODEL_PATH = (
        Path(__file__).resolve().parents[1]
        / "output"
        / "requirement_classifier_ml.pkl"
    )

    def __init__(self):
        self.model = Pipeline([
            ("tfidf", TfidfVectorizer(
                ngram_range=(1, 2),
                max_features=10000,
                stop_words="english"
            )),
            ("classifier", LogisticRegression(
                max_iter=1000,
                class_weight="balanced"
            ))
        ])

        self.is_trained = False

    def train(self, requirements, labels):
        if len(requirements) != len(labels):
            raise ValueError("Requirements and labels must match.")

        if len(set(labels)) < 2:
            raise ValueError("At least two categories are required.")

        self.model.fit(requirements, labels)
        self.is_trained = True

    def predict(self, requirement):
        if not self.is_trained:
            raise RuntimeError("Train the model before prediction.")

        prediction = self.model.predict([requirement])[0]
        probabilities = self.model.predict_proba([requirement])[0]

        return {
            "category": prediction,
            "confidence": float(max(probabilities)),
            "method": "TF-IDF + Logistic Regression"
        }

    def save(self, path=None):
        path = Path(path) if path else self.DEFAULT_MODEL_PATH
        os.makedirs(os.path.dirname(path), exist_ok=True)
        joblib.dump(self.model, path)

    def load(self, path=None):
        path = Path(path) if path else self.DEFAULT_MODEL_PATH
        self.model = joblib.load(path)
        self.is_trained = True
