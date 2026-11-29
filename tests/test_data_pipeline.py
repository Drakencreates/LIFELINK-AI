"""
Test Suite for LIFELINK AI Phase 1 Data Pipeline.

Verifies:
1. UCI ingestion
2. UCI schema validation
3. Donor feature engineering
4. Synthetic data reproducibility
5. Demand schema
6. Inventory schema
7. Emergency schema
8. Blood-group validation
9. Date validation
10. Expiry validation
11. Negative quantity detection
12. Chronological split integrity
13. Duplicate detection
14. Referential consistency
"""

import os
import sys
import json
import pytest
import pandas as pd
import numpy as np

# Add scripts directory to path
SCRIPTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "scripts"))
sys.path.insert(0, SCRIPTS_DIR)

from ingest_uci import ingest, RAW_FILE_PATH, EXPECTED_COLUMNS
from engineer_donor_features import engineer_features, PROCESSED_FILE_PATH
from generate_synthetic_data import (
    generate_all, generate_demand_data, generate_inventory_data,
    generate_emergency_requests, generate_synthetic_donors,
    BLOOD_GROUPS, COMPONENTS, BLOOD_BANKS, HOSPITALS, RANDOM_SEED, SYNTHETIC_DIR
)
from split_demand_data import split_demand_chronologically, SPLITS_DIR
from validate_data import (
    validate_uci_donor_data, validate_demand_data,
    validate_inventory_data, validate_emergency_requests,
    validate_synthetic_donors, VALID_BLOOD_GROUPS, VALID_COMPONENTS
)

# --- Test Fixtures ---
@pytest.fixture(scope="session", autouse=True)
def setup_pipeline_data():
    """Ensures raw, processed, and synthetic data are generated for testing."""
    ingest()
    engineer_features()
    generate_all()
    split_demand_chronologically()

# --- 1. UCI Ingestion Test ---
def test_uci_ingestion():
    assert os.path.exists(RAW_FILE_PATH), "Raw UCI file must exist"
    df = pd.read_csv(RAW_FILE_PATH)
    assert len(df) == 748, f"Expected 748 rows in UCI Transfusion dataset, got {len(df)}"
    assert list(df.columns) == EXPECTED_COLUMNS, "UCI columns must match original specifications"

# --- 2. UCI Schema Validation ---
def test_uci_schema_validation():
    df = pd.read_csv(RAW_FILE_PATH)
    report = validate_uci_donor_data(df)
    assert report["is_valid"] is True, f"UCI dataset validation failed: {report['errors']}"
    assert report["rows"] == 748
    assert report["missing_values"] == 0
    # Invariant: Recency <= Time
    assert (df["Recency (months)"] <= df["Time (months)"]).all(), "Donor Recency cannot exceed Time"

# --- 3. Donor Feature Engineering ---
def test_donor_feature_engineering():
    assert os.path.exists(PROCESSED_FILE_PATH), "Processed donor features file must exist"
    df = pd.read_csv(PROCESSED_FILE_PATH)
    assert len(df) == 748
    expected_engineered = [
        "recency_months", "frequency_times", "monetary_cc", "time_months",
        "donation_regularity", "recency_to_time_ratio",
        "recency_log", "frequency_log", "monetary_log", "time_log",
        "target_donated"
    ]
    for col in expected_engineered:
        assert col in df.columns, f"Missing engineered column: {col}"
    assert df.isnull().sum().sum() == 0, "No NaNs allowed in engineered feature set"
    assert set(df["target_donated"].unique()).issubset({0, 1}), "Target must be binary 0 or 1"

# --- 4. Synthetic Data Reproducibility ---
def test_synthetic_data_reproducibility():
    df1 = generate_demand_data()
    df2 = generate_demand_data()
    pd.testing.assert_frame_equal(df1, df2, check_exact=True)
    
    inv1 = generate_inventory_data()
    inv2 = generate_inventory_data()
    pd.testing.assert_frame_equal(inv1, inv2, check_exact=True)

# --- 5. Demand Schema ---
def test_demand_schema():
    df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "demand.csv"))
    report = validate_demand_data(df)
    assert report["is_valid"] is True, f"Demand validation failed: {report['errors']}"
    expected_cols = [
        "date", "blood_bank_id", "blood_group", "component",
        "units_requested", "units_issued", "emergency_requests", "region"
    ]
    assert list(df.columns) == expected_cols

# --- 6. Inventory Schema ---
def test_inventory_schema():
    df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "inventory.csv"))
    report = validate_inventory_data(df)
    assert report["is_valid"] is True, f"Inventory validation failed: {report['errors']}"
    assert df["inventory_id"].is_unique, "All inventory_ids must be unique"

# --- 7. Emergency Schema ---
def test_emergency_schema():
    df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "emergency_requests.csv"))
    report = validate_emergency_requests(df)
    assert report["is_valid"] is True, f"Emergency requests validation failed: {report['errors']}"
    assert df["request_id"].is_unique, "All request_ids must be unique"

# --- 8. Blood Group Validation ---
def test_blood_group_validation():
    for filename in ["demand.csv", "inventory.csv", "emergency_requests.csv", "donors.csv"]:
        df = pd.read_csv(os.path.join(SYNTHETIC_DIR, filename))
        invalid_bgs = set(df["blood_group"].unique()) - set(VALID_BLOOD_GROUPS)
        assert len(invalid_bgs) == 0, f"Found invalid blood groups in {filename}: {invalid_bgs}"

# --- 9. Date Validation ---
def test_date_validation():
    demand_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "demand.csv"))
    dates = pd.to_datetime(demand_df["date"], errors="coerce")
    assert dates.notnull().all(), "All dates in demand.csv must be valid ISO dates"

# --- 10. Expiry Validation ---
def test_expiry_validation():
    df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "inventory.csv"))
    c_dates = pd.to_datetime(df["collection_date"])
    e_dates = pd.to_datetime(df["expiry_date"])
    assert (e_dates > c_dates).all(), "Every batch expiry_date must strictly exceed collection_date"

# --- 11. Negative Quantity Detection ---
def test_negative_quantity_detection():
    demand_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "demand.csv"))
    assert (demand_df["units_requested"] >= 0).all(), "units_requested cannot be negative"
    assert (demand_df["units_issued"] >= 0).all(), "units_issued cannot be negative"
    assert (demand_df["emergency_requests"] >= 0).all(), "emergency_requests cannot be negative"
    
    inv_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "inventory.csv"))
    assert (inv_df["units_available"] >= 0).all(), "units_available cannot be negative"

# --- 12. Chronological Split Integrity ---
def test_chronological_split_integrity():
    train_df = pd.read_csv(os.path.join(SPLITS_DIR, "train.csv"))
    val_df = pd.read_csv(os.path.join(SPLITS_DIR, "val.csv"))
    test_df = pd.read_csv(os.path.join(SPLITS_DIR, "test.csv"))
    
    train_max = pd.to_datetime(train_df["date"].max())
    val_min = pd.to_datetime(val_df["date"].min())
    val_max = pd.to_datetime(val_df["date"].max())
    test_min = pd.to_datetime(test_df["date"].min())
    
    assert train_max < val_min, f"Chronological leak: Train max ({train_max}) >= Val min ({val_min})"
    assert val_max < test_min, f"Chronological leak: Val max ({val_max}) >= Test min ({test_min})"

# --- 13. Duplicate Detection ---
def test_duplicate_detection_engine():
    # Test validator catches duplicate inventory IDs
    test_df = pd.DataFrame([{
        "inventory_id": "INV-000001",
        "blood_bank_id": "BB-001",
        "blood_group": "A+",
        "component": "PRBC",
        "units_available": 10,
        "collection_date": "2026-02-01",
        "expiry_date": "2026-03-15",
        "location": "28.6139,77.2090",
        "region": "North"
    }] * 2)
    report = validate_inventory_data(test_df)
    assert report["is_valid"] is False
    assert any("Duplicate" in err for err in report["errors"])

# --- 14. Referential Consistency ---
def test_referential_consistency():
    valid_bb_ids = {bb["id"] for bb in BLOOD_BANKS}
    valid_hosp_ids = {h["id"] for h in HOSPITALS}
    
    demand_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "demand.csv"))
    assert set(demand_df["blood_bank_id"].unique()).issubset(valid_bb_ids)
    
    inv_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "inventory.csv"))
    assert set(inv_df["blood_bank_id"].unique()).issubset(valid_bb_ids)
    
    emerg_df = pd.read_csv(os.path.join(SYNTHETIC_DIR, "emergency_requests.csv"))
    assert set(emerg_df["hospital_id"].unique()).issubset(valid_hosp_ids)
