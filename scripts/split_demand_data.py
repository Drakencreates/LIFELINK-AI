"""
Chronological Time-Series Split Utility for Demand Forecasting.

Enforces strict chronological partitioning (Train -> Validation -> Test)
without random shuffling to prevent future data leakage.
"""

import os
import json
import pandas as pd

DEMAND_CSV_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "synthetic", "demand.csv"))
SPLITS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "processed", "demand_splits"))
METADATA_PATH = os.path.join(SPLITS_DIR, "splits_metadata.json")

def split_demand_chronologically(
    input_path: str = DEMAND_CSV_PATH,
    train_end: str = "2025-06-30",
    val_end: str = "2025-09-30"
) -> dict:
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Demand data not found at {input_path}. Please run generate_synthetic_data.py first.")
        
    df = pd.read_csv(input_path)
    df["date_dt"] = pd.to_datetime(df["date"])
    
    # Sort explicitly by date to ensure strict chronological order
    df = df.sort_values(by="date_dt")
    
    train_df = df[df["date_dt"] <= pd.to_datetime(train_end)].drop(columns=["date_dt"])
    val_df = df[(df["date_dt"] > pd.to_datetime(train_end)) & (df["date_dt"] <= pd.to_datetime(val_end))].drop(columns=["date_dt"])
    test_df = df[df["date_dt"] > pd.to_datetime(val_end)].drop(columns=["date_dt"])
    
    os.makedirs(SPLITS_DIR, exist_ok=True)
    
    train_path = os.path.join(SPLITS_DIR, "train.csv")
    val_path = os.path.join(SPLITS_DIR, "val.csv")
    test_path = os.path.join(SPLITS_DIR, "test.csv")
    
    train_df.to_csv(train_path, index=False)
    val_df.to_csv(val_path, index=False)
    test_df.to_csv(test_path, index=False)
    
    # Invariant Verification: Date disjointness
    train_dates = set(train_df["date"].unique())
    val_dates = set(val_df["date"].unique())
    test_dates = set(test_df["date"].unique())
    
    train_val_overlap = len(train_dates.intersection(val_dates))
    val_test_overlap = len(val_dates.intersection(test_dates))
    train_test_overlap = len(train_dates.intersection(test_dates))
    
    assert train_val_overlap == 0, f"Leakage detected: {train_val_overlap} overlapping dates between Train & Val"
    assert val_test_overlap == 0, f"Leakage detected: {val_test_overlap} overlapping dates between Val & Test"
    assert train_test_overlap == 0, f"Leakage detected: {train_test_overlap} overlapping dates between Train & Test"
    
    metadata = {
        "split_strategy": "Chronological (Time-Series Disjoint)",
        "source_file": input_path,
        "total_records": len(df),
        "splits": {
            "train": {
                "file": "train.csv",
                "rows": len(train_df),
                "ratio": round(len(train_df) / len(df), 4),
                "date_min": train_df["date"].min(),
                "date_max": train_df["date"].max(),
                "unique_days": len(train_dates)
            },
            "validation": {
                "file": "val.csv",
                "rows": len(val_df),
                "ratio": round(len(val_df) / len(df), 4),
                "date_min": val_df["date"].min(),
                "date_max": val_df["date"].max(),
                "unique_days": len(val_dates)
            },
            "test": {
                "file": "test.csv",
                "rows": len(test_df),
                "ratio": round(len(test_df) / len(df), 4),
                "date_min": test_df["date"].min(),
                "date_max": test_df["date"].max(),
                "unique_days": len(test_dates)
            }
        },
        "leakage_check": {
            "train_val_overlap": train_val_overlap,
            "val_test_overlap": val_test_overlap,
            "train_test_overlap": train_test_overlap,
            "is_valid": True
        }
    }
    
    with open(METADATA_PATH, "w") as f:
        json.dump(metadata, f, indent=2)
        
    print(f"[Chronological Split] Complete: Train={len(train_df)} ({metadata['splits']['train']['date_min']} to {metadata['splits']['train']['date_max']}), Val={len(val_df)}, Test={len(test_df)}")
    return metadata

if __name__ == "__main__":
    split_demand_chronologically()
