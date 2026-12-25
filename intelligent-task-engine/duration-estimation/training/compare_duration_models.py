import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
import joblib

from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

df = pd.read_csv("duration-estimation/datasets/duration_estimation_dataset.csv")

# Same test split used during initial training
from sklearn.model_selection import train_test_split

TARGET = "simulated_effort_hours"

X = df.drop(columns=[TARGET])
y = df[TARGET]

X_train, X_test, y_train, y_test = train_test_split(
    X, y,
    test_size=0.20,
    random_state=42
)

models = {
    "Gradient Boosting": joblib.load(
        "duration-estimation/models/duration_estimation_model.pkl"
    )
}

# Train a comparison Random Forest with the same preprocessing
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor

categorical = X.select_dtypes(
    include=["object", "str", "category"]
).columns.tolist()

numerical = X.select_dtypes(
    include=["number"]
).columns.tolist()

preprocessor = ColumnTransformer([
    ("categorical", Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore"))
    ]), categorical),

    ("numerical", Pipeline([
        ("imputer", SimpleImputer(strategy="median"))
    ]), numerical)
])

rf_model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestRegressor(
        n_estimators=200,
        max_depth=15,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    ))
])

rf_model.fit(X_train, y_train)

models["Random Forest"] = rf_model

# Focused test subset
subset = df[
    (df["task_type"] == "documentation") &
    (df["complexity"] == "low") &
    (df["story_points"] == 2)
]

X_subset = subset.drop(columns=[TARGET])
y_subset = subset[TARGET]

print("\nDOCUMENTATION TASK MODEL COMPARISON")
print("=" * 60)

for name, model in models.items():

    predictions = model.predict(X_subset)

    mae = mean_absolute_error(y_subset, predictions)
    rmse = mean_squared_error(
        y_subset, predictions
    ) ** 0.5
    r2 = r2_score(y_subset, predictions)

    print(f"\n{name}")
    print("MAE:", round(mae, 3))
    print("RMSE:", round(rmse, 3))
    print("R2:", round(r2, 4))

print("\nCOMPARISON COMPLETED")
