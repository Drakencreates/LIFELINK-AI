"""
Master Data Pipeline Orchestrator for Phase 1.

Executes:
1. UCI Dataset Ingestion & Raw Checksum Verification
2. UCI Donor Validation
3. Donor Feature Engineering
4. Synthetic Operational Data Generation
5. Comprehensive Data Validation Engine
6. Chronological Time-Series Split Generation
7. Outputs Consolidated Phase 1 Quality Report
"""

import os
import json
import pandas as pd

from ingest_uci import ingest
from engineer_donor_features import engineer_features
from generate_synthetic_data import generate_all
from split_demand_data import split_demand_chronologically
from validate_data import (
    validate_uci_donor_data,
    validate_demand_data,
    validate_inventory_data,
    validate_emergency_requests,
    validate_synthetic_donors
)

REPORT_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "data_quality_report.json"))

def run_master_pipeline() -> dict:
    print("============================================================")
    print("LIFELINK AI — MASTER DATA PIPELINE EXECUTION (PHASE 1)")
    print("============================================================")
    
    # 1. UCI Ingestion
    print("\n[Step 1/6] Ingesting UCI Blood Transfusion Dataset...")
    uci_meta = ingest()
    
    # 2. Validate Raw UCI
    print("\n[Step 2/6] Validating Raw UCI Donor Dataset...")
    df_raw_uci = pd.read_csv(uci_meta["local_path"])
    uci_val_report = validate_uci_donor_data(df_raw_uci)
    
    # 3. Donor Feature Engineering
    print("\n[Step 3/6] Running Donor Feature Engineering...")
    df_processed_donors = engineer_features()
    
    # 4. Generate Synthetic Operational Suite
    print("\n[Step 4/6] Generating Deterministic Synthetic Operational Data...")
    synth_meta = generate_all()
    
    # 5. Validate All Synthetic Datasets
    print("\n[Step 5/6] Running Validation Engine on Operational Datasets...")
    synth_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "synthetic"))
    
    df_demand = pd.read_csv(os.path.join(synth_dir, "demand.csv"))
    demand_val = validate_demand_data(df_demand)
    
    df_inv = pd.read_csv(os.path.join(synth_dir, "inventory.csv"))
    inv_val = validate_inventory_data(df_inv)
    
    df_emerg = pd.read_csv(os.path.join(synth_dir, "emergency_requests.csv"))
    emerg_val = validate_emergency_requests(df_emerg)
    
    df_donors = pd.read_csv(os.path.join(synth_dir, "donors.csv"))
    donors_val = validate_synthetic_donors(df_donors)
    
    # 6. Chronological Splits
    print("\n[Step 6/6] Generating Chronological Demand Splits...")
    split_meta = split_demand_chronologically()
    
    # Master Quality Report
    master_report = {
        "pipeline_name": "LIFELINK AI Phase 1 Data Pipeline",
        "status": "SUCCESS",
        "datasets": {
            "uci_donor_raw": uci_val_report,
            "processed_donor_features": {
                "rows": len(df_processed_donors),
                "columns": len(df_processed_donors.columns),
                "missing_values": int(df_processed_donors.isnull().sum().sum()),
                "target_distribution": {
                    "0_did_not_donate": int((df_processed_donors["target_donated"] == 0).sum()),
                    "1_donated": int((df_processed_donors["target_donated"] == 1).sum())
                }
            },
            "synthetic_demand": demand_val,
            "synthetic_inventory": inv_val,
            "synthetic_emergency_requests": emerg_val,
            "synthetic_donors": donors_val
        },
        "chronological_splits": split_meta,
        "uci_metadata": uci_meta,
        "synthetic_metadata": synth_meta
    }
    
    with open(REPORT_PATH, "w") as f:
        json.dump(master_report, f, indent=2)
        
    print("\n============================================================")
    print(f"PIPELINE COMPLETE: Quality report saved to {REPORT_PATH}")
    print("============================================================")
    return master_report

if __name__ == "__main__":
    run_master_pipeline()
