import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

data = pd.read_csv(
    "requirement-to-task/datasets/Software_Requirement_Agile.csv",
    sep="\t"
)

print("\nDATASET DIVERSITY ANALYSIS")
print("=" * 50)

print("Total records:", len(data))
print("Exact duplicate requirements:",
      data["requirement"].duplicated().sum())

data["word_count"] = data["requirement"].str.split().str.len()

print("\nWORD COUNT BY CATEGORY")
print(
    data.groupby("category")["word_count"]
    .agg(["mean", "min", "max"])
    .round(2)
)

print("\nUNIQUE REQUIREMENTS BY CATEGORY")

for category, group in data.groupby("category"):
    unique_count = group["requirement"].nunique()
    print(
        f"{category}: {unique_count}/{len(group)} unique"
    )

print("\nSHORTEST REQUIREMENTS")

for category, group in data.groupby("category"):
    print(f"\n{category}:")
    print(
        group.nsmallest(3, "word_count")["requirement"]
        .to_string(index=False)
    )
