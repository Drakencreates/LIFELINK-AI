"""
Donor Feature Engineering Pipeline for LIFELINK AI (Leakage-Hardened).

Transforms raw UCI Blood Transfusion features into domain-specific,
engineered features without target leakage or global distribution leakage.
Standardization/scaling is strictly delegated to the model training pipeline.
"""

import os
import json
import pandas as pd
import numpy as np

RAW_FILE_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "raw", "blood_transfusion.csv"))
PROCESSED_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "processed"))
PROCESSED_FILE_PATH = os.path.join(PROCESSED_DIR, "donor_features.csv")
FEATURE_METADATA_PATH = os.path.join(PROCESSED_DIR, "donor_features_metadata.json")

def engineer_features(input_path: str = RAW_FILE_PATH) -> pd.DataFrame:
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Raw data file not found at: {input_path}. Please run ingest_uci.py first.")
        
    df_raw = pd.read_csv(input_path)
    
    # 1. Base Feature Renaming & Typing
    df_clean = pd.DataFrame()
    df_clean["recency_months"] = df_raw["Recency (months)"].astype(float)
    df_clean["frequency_times"] = df_raw["Frequency (times)"].astype(float)
    df_clean["monetary_cc"] = df_raw["Monetary (c.c. blood)"].astype(float)
    df_clean["time_months"] = df_raw["Time (months)"].astype(float)
    
    # Target column (Strictly segregated)
    target_col_raw = "whether he/she donated blood in March 2007"
    df_clean["target_donated"] = df_raw[target_col_raw].astype(int)
    
    # 2. Domain-Specific Ratio Features (Row-wise deterministic transformations)
    # Donation Regularity: Donations per month of donor tenure
    df_clean["donation_regularity"] = df_clean["frequency_times"] / (df_clean["time_months"] + 1.0)
    
    # Recency to Time Ratio: What fraction of donor history has passed since last donation
    df_clean["recency_to_time_ratio"] = df_clean["recency_months"] / (df_clean["time_months"] + 1.0)
    
    # Log transformations to reduce skewness in RFM distributions (Row-wise monotonic)
    df_clean["recency_log"] = np.log1p(df_clean["recency_months"])
    df_clean["frequency_log"] = np.log1p(df_clean["frequency_times"])
    df_clean["monetary_log"] = np.log1p(df_clean["monetary_cc"])
    df_clean["time_log"] = np.log1p(df_clean["time_months"])
    
    os.makedirs(PROCESSED_DIR, exist_ok=True)
    df_clean.to_csv(PROCESSED_FILE_PATH, index=False)
    
    transformations_doc = [
        {
            "original_feature": "Recency (months)",
            "processed_feature": "recency_months",
            "transformation": "Cast to float",
            "reason": "Ensure uniform numeric data typing"
        },
        {
            "original_feature": "Frequency (times)",
            "processed_feature": "frequency_times",
            "transformation": "Cast to float",
            "reason": "Ensure uniform numeric data typing"
        },
        {
            "original_feature": "Monetary (c.c. blood)",
            "processed_feature": "monetary_cc",
            "transformation": "Cast to float",
            "reason": "Quantifies total lifetime volume in cubic centimeters (250cc * Frequency)"
        },
        {
            "original_feature": "Time (months)",
            "processed_feature": "time_months",
            "transformation": "Cast to float",
            "reason": "Quantifies donor tenure duration"
        },
        {
            "original_feature": "Frequency / Time",
            "processed_feature": "donation_regularity",
            "transformation": "frequency_times / (time_months + 1)",
            "reason": "Measures donor loyalty rate per active month; +1 avoids division by zero"
        },
        {
            "original_feature": "Recency / Time",
            "processed_feature": "recency_to_time_ratio",
            "transformation": "recency_months / (time_months + 1)",
            "reason": "Measures donor dormancy; high ratio signifies a lapsed donor"
        },
        {
            "original_feature": "RFM raw values",
            "processed_feature": "*_log",
            "transformation": "np.log1p(x)",
            "reason": "Dampens heavy positive skew in donation counts and months"
        }
    ]
    
    metadata = {
        "dataset_name": "Processed Donor Features (Leakage-Hardened)",
        "raw_source": RAW_FILE_PATH,
        "processed_file": PROCESSED_FILE_PATH,
        "rows": len(df_clean),
        "total_columns": len(df_clean.columns),
        "feature_transformations": transformations_doc,
        "standardization_policy": "Delegated strictly to training pipeline (fit on X_train only)",
        "target_column": "target_donated",
        "target_balance": {
            "0_did_not_donate": int((df_clean["target_donated"] == 0).sum()),
            "1_donated": int((df_clean["target_donated"] == 1).sum()),
            "positive_class_ratio": float(df_clean["target_donated"].mean())
        }
    }
    
    with open(FEATURE_METADATA_PATH, "w") as f:
        json.dump(metadata, f, indent=2)
        
    print(f"[Feature Engineering] Hardened features saved: {len(df_clean)} rows to {PROCESSED_FILE_PATH}")
    return df_clean

if __name__ == "__main__":
    engineer_features()
