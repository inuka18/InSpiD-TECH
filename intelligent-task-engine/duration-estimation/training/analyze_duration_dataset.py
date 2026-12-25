import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

FILE_PATH = "duration-estimation/datasets/duration_estimation_dataset.csv"

df = pd.read_csv(FILE_PATH)

print("=" * 55)
print("DURATION ESTIMATION DATASET QUALITY REPORT")
print("=" * 55)

print("\n1. Dataset shape:")
print(df.shape)

print("\n2. Missing values:")
print(df.isnull().sum())

print("\n3. Duplicate records:")
print(df.duplicated().sum())

print("\n4. Data types:")
print(df.dtypes)

print("\n5. Task type distribution:")
print(df["task_type"].value_counts())

print("\n6. Effort statistics:")
print(df["simulated_effort_hours"].describe())

print("\n7. Average effort by task type:")
print(
    df.groupby("task_type")["simulated_effort_hours"]
    .agg(["count", "mean", "median", "min", "max"])
    .round(2)
)

print("\n8. Average effort by complexity:")
print(
    df.groupby("complexity")["simulated_effort_hours"]
    .mean()
    .round(2)
)

print("\n9. Average effort by experience:")
print(
    df.groupby("experience_level")["simulated_effort_hours"]
    .mean()
    .round(2)
)

print("\n10. Correlation with target:")
print(
    df.select_dtypes(include="number")
    .corr()["simulated_effort_hours"]
    .sort_values(ascending=False)
)

print("\nDATASET QUALITY CHECK COMPLETED")
