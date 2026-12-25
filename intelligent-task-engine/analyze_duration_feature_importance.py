
import pandas as pd
import joblib

MODEL_PATH = "output/duration_estimation_model.pkl"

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
    "output/duration_feature_importance.csv",
    index=False
)

print("\nSaved: output/duration_feature_importance.csv")
