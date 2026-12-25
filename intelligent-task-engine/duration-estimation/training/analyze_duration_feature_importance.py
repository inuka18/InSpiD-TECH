import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd
import joblib

MODEL_PATH = "duration-estimation/models/duration_estimation_model.pkl"

model = joblib.load(MODEL_PATH)

preprocessor = model.named_steps["preprocessor"]
regressor = model.named_steps["model"]

feature_names = preprocessor.get_feature_names_out()

importance = regressor.feature_importances_

importance_df = pd.DataFrame({
    "feature": feature_names,
    "importance": importance
})

importance_df = importance_df.sort_values(
    by="importance",
    ascending=False
)

print("\nDURATION ESTIMATION FEATURE IMPORTANCE")
print("=" * 55)

print(importance_df.to_string(index=False))

print("\nTOP 10 FEATURES")
print("=" * 55)

print(importance_df.head(10).to_string(index=False))

importance_df.to_csv(
    "duration-estimation/models/duration_feature_importance.csv",
    index=False
)

print("\nSaved: duration-estimation/models/duration_feature_importance.csv")
