import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


from nlp.requirement_classifier_ml import RequirementClassifierML

model = RequirementClassifierML()
model.load()

pipeline = model.model

vectorizer = pipeline.named_steps["tfidf"]
classifier = pipeline.named_steps["classifier"]

feature_names = vectorizer.get_feature_names_out()
categories = classifier.classes_

print("\nTOP LEARNED FEATURES BY CATEGORY")
print("=" * 45)

for index, category in enumerate(categories):

    coefficients = classifier.coef_[index]

    top_indices = coefficients.argsort()[-15:][::-1]

    print(f"\nCATEGORY: {category.upper()}")

    for feature_index in top_indices:
        print(
            feature_names[feature_index],
            round(coefficients[feature_index], 4)
        )
