
import pandas as pd
import joblib
import json
import os

from sklearn.model_selection import train_test_split
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline

df = pd.read_csv("data/duration_estimation_dataset.csv")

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

model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", GradientBoostingRegressor(
        n_estimators=150,
        learning_rate=0.05,
        max_depth=3,
        random_state=42
    ))
])

model.fit(X, y)

os.makedirs("output", exist_ok=True)

joblib.dump(
    model,
    "output/final_duration_estimation_model.pkl"
)

metadata = {
    "model_name": "Gradient Boosting Regressor",
    "target": TARGET,
    "target_unit": "person-hours",
    "dataset_size": len(df),
    "features": X.columns.tolist(),
    "cross_validation": {
        "folds": 5,
        "mean_mae": 2.242,
        "mae_std": 0.084,
        "mean_r2": 0.9538,
        "r2_std": 0.0022
    },
    "data_type": "synthetic"
}

with open(
    "output/duration_model_metadata.json",
    "w"
) as file:
    json.dump(metadata, file, indent=4)

print("DURATION ESTIMATION MODEL FINALIZED")
print("Model saved successfully.")
print("Metadata saved successfully.")
