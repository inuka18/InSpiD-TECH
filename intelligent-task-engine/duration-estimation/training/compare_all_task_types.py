import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
import joblib

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import (
    RandomForestRegressor,
    GradientBoostingRegressor
)
from sklearn.metrics import mean_absolute_error, r2_score

df = pd.read_csv("duration-estimation/datasets/duration_estimation_dataset.csv")

TARGET = "simulated_effort_hours"

X = df.drop(columns=[TARGET])
y = df[TARGET]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)

categorical = X.select_dtypes(
    include=["object", "str", "category"]
).columns.tolist()

numerical = X.select_dtypes(
    include=["number"]
).columns.tolist()

preprocessor = ColumnTransformer([
    ("cat", Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore"))
    ]), categorical),

    ("num", SimpleImputer(strategy="median"), numerical)
])

models = {
    "Random Forest": RandomForestRegressor(
        n_estimators=200,
        max_depth=15,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    ),

    "Gradient Boosting": GradientBoostingRegressor(
        n_estimators=150,
        learning_rate=0.05,
        max_depth=3,
        random_state=42
    )
}

results = []

for name, estimator in models.items():

    model = Pipeline([
        ("preprocessor", preprocessor),
        ("model", estimator)
    ])

    model.fit(X_train, y_train)
    predictions = model.predict(X_test)

    results.append({
        "model": name,
        "overall_mae": mean_absolute_error(
            y_test, predictions
        ),
        "overall_r2": r2_score(
            y_test, predictions
        )
    })

    print(f"\n{name} - Task Type Results")

    for task_type in sorted(X_test["task_type"].unique()):

        mask = X_test["task_type"] == task_type

        mae = mean_absolute_error(
            y_test[mask],
            predictions[mask]
        )

        r2 = r2_score(
            y_test[mask],
            predictions[mask]
        )

        print(
            f"{task_type:22} "
            f"MAE: {mae:.3f} | R2: {r2:.4f}"
        )

print("\nOVERALL MODEL COMPARISON")
print(pd.DataFrame(results).to_string(index=False))

print("\nCOMPARISON COMPLETED")
