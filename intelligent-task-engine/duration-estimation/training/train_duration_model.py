import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import os
import joblib
import pandas as pd
from datetime import datetime, timezone

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer

from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor

from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


# 1. Load dataset
DATA_PATH = "duration-estimation/datasets/duration_estimation_dataset.csv"
df = pd.read_csv(DATA_PATH)

TARGET = "simulated_effort_hours"

X = df.drop(columns=[TARGET])
y = df[TARGET]


# 2. Identify feature types
categorical_features = X.select_dtypes(
    include=["object", "str", "category"]
).columns.tolist()

numerical_features = X.select_dtypes(
    include=["number"]
).columns.tolist()


# 3. Preprocessing
preprocessor = ColumnTransformer(
    transformers=[
        (
            "categorical",
            Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("encoder", OneHotEncoder(handle_unknown="ignore"))
            ]),
            categorical_features
        ),
        (
            "numerical",
            Pipeline([
                ("imputer", SimpleImputer(strategy="median"))
            ]),
            numerical_features
        )
    ]
)


# 4. Train-test split
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42
)


# 5. Define models
models = {
    "Linear Regression": LinearRegression(),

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


# 6. Train and evaluate
results = []
trained_models = {}

print("\nDURATION ESTIMATION MODEL TRAINING")
print("=" * 60)

for name, model in models.items():

    pipeline = Pipeline([
        ("preprocessor", preprocessor),
        ("model", model)
    ])

    pipeline.fit(X_train, y_train)

    predictions = pipeline.predict(X_test)

    mae = mean_absolute_error(y_test, predictions)
    rmse = mean_squared_error(y_test, predictions) ** 0.5
    r2 = r2_score(y_test, predictions)

    results.append({
        "Model": name,
        "MAE": round(mae, 3),
        "RMSE": round(rmse, 3),
        "R2": round(r2, 4)
    })

    trained_models[name] = pipeline

    print(f"\n{name}")
    print(f"MAE:  {mae:.3f} hours")
    print(f"RMSE: {rmse:.3f} hours")
    print(f"R2:   {r2:.4f}")


# 7. Compare models
results_df = pd.DataFrame(results)

print("\nMODEL COMPARISON")
print("=" * 60)
print(
    results_df.sort_values(
        by="MAE"
    ).to_string(index=False)
)


# 8. Save the best model
best_model_name = results_df.sort_values(
    by="MAE"
).iloc[0]["Model"]

best_model = trained_models[best_model_name]

version = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
os.makedirs("duration-estimation/models/versions", exist_ok=True)

model_path = f"duration-estimation/models/versions/duration_estimation_{version}.pkl"

joblib.dump(best_model, model_path)

print("\nBEST MODEL:", best_model_name)
print("Saved model:", model_path)
print("\nTRAINING COMPLETED")
