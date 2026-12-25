import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))

import pandas as pd
from datetime import datetime, timezone

from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)

from nlp.requirement_classifier_ml import RequirementClassifierML

# Load real dataset
data = pd.read_csv(
    "requirement-to-task/datasets/Software_Requirement_Agile.csv",
    sep="\t"
)

X = data["requirement"].astype(str)
y = data["category"].astype(str)

# 80% training, 20% testing
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

# Train
classifier = RequirementClassifierML()
classifier.train(X_train.tolist(), y_train.tolist())

# Predict
predictions = [
    classifier.predict(text)["category"]
    for text in X_test
]

# Evaluate
print("\nAccuracy:", accuracy_score(y_test, predictions))

print("\nClassification Report:")
print(classification_report(y_test, predictions, zero_division=0))

print("\nConfusion Matrix:")
print(confusion_matrix(y_test, predictions))

# Save a versioned candidate. The inference artifact is changed only after
# the candidate has been evaluated and explicitly promoted.
version = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
model_path = f"requirement-to-task/models/versions/requirement_classifier_{version}.pkl"
classifier.save(model_path)

print(f"\nVersioned candidate saved: {model_path}")
