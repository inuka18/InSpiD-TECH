import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

from sklearn.model_selection import StratifiedKFold, cross_validate
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor

df = pd.read_csv("duration-estimation/datasets/duration_estimation_dataset.csv")

TARGET = "simulated_effort_hours"

X = df.drop(columns=[TARGET])
y = df[TARGET]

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

cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42
)

print("\n5-FOLD CROSS VALIDATION")
print("=" * 60)

for name, estimator in models.items():

    pipeline = Pipeline([
        ("preprocessor", preprocessor),
        ("model", estimator)
    ])

    scores = cross_validate(
        pipeline,
        X,
        y,
        cv=cv.split(X, X["task_type"]),
        scoring={
            "mae": "neg_mean_absolute_error",
            "r2": "r2"
        },
        n_jobs=-1
    )

    mae_scores = -scores["test_mae"]
    r2_scores = scores["test_r2"]

    print(f"\n{name}")
    print("MAE per fold:", mae_scores.round(3))
    print("Mean MAE:", round(mae_scores.mean(), 3))
    print("MAE standard deviation:", round(mae_scores.std(), 3))
    print("Mean R2:", round(r2_scores.mean(), 4))
    print("R2 standard deviation:", round(r2_scores.std(), 4))

print("\nVALIDATION COMPLETED")
