import sys
from pathlib import Path as _BootstrapPath
_ENGINE_ROOT = _BootstrapPath(__file__).resolve().parents[2]
if str(_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(_ENGINE_ROOT))


import pandas as pd

FILE = "requirement-to-task/datasets/Software_Requirement_Agile_Improved.csv"

df = pd.read_csv(FILE, sep="\t")

print("DATASET QUALITY CHECK")
print("=" * 50)

for category in sorted(df["category"].unique()):
    subset = df[df["category"] == category]

    print(f"\nCATEGORY: {category.upper()}")
    print("-" * 50)

    # Show the shortest requirements
    print("\nShortest requirements:")
    print(
        subset.assign(
            word_count=subset["requirement"].str.split().str.len()
        )
        .nsmallest(5, "word_count")["requirement"]
        .to_string(index=False)
    )

    # Show requirements with suspicious generic wording
    suspicious = subset[
        subset["requirement"].str.contains(
            r"acceptable|confidential documents|database servers|"
            r"personal information|security policies|"
            r"system resources|100 steps",
            case=False,
            regex=True
        )
    ]

    print("\nPotentially suspicious requirements:")
    print(suspicious["requirement"].head(10).to_string(index=False))

print("\nQUALITY CHECK COMPLETED")
