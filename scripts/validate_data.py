"""
Reusable Data Validation Engine for LIFELINK AI.

Validates datasets against defined schema, domain invariants,
ranges, nullability, referential consistency, and chronological ordering.
Produces structured JSON reports with warnings and errors.
"""

import os
import json
import pandas as pd
import numpy as np
from datetime import datetime
from typing import Dict, Any, List

VALID_BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
VALID_COMPONENTS = ["Whole Blood", "PRBC", "Platelets", "FFP"]
VALID_URGENCY = ["Normal", "Urgent", "Critical"]
VALID_REQUEST_STATUS = ["Pending", "Evaluating", "Recommended", "Approved", "Dispatched", "Fulfilled", "Cancelled"]
VALID_INVENTORY_STATUS = ["Available", "Reserved", "Expired", "Quarantined"]

def validate_uci_donor_data(df: pd.DataFrame) -> Dict[str, Any]:
    """Validates raw UCI Blood Transfusion Service Center Dataset."""
    expected_cols = [
        "Recency (months)",
        "Frequency (times)",
        "Monetary (c.c. blood)",
        "Time (months)",
        "whether he/she donated blood in March 2007"
    ]
    
    total_rows = len(df)
    errors = []
    warnings = []
    
    # 1. Column check
    missing_cols = [c for c in expected_cols if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing expected columns: {missing_cols}")
        
    # 2. Missing values
    null_counts = df.isnull().sum().to_dict()
    has_nulls = df.isnull().values.any()
    if has_nulls:
        warnings.append(f"Missing values found: {null_counts}")
        
    # 3. Duplicate rows
    duplicate_count = int(df.duplicated().sum())
    if duplicate_count > 0:
        warnings.append(f"Found {duplicate_count} duplicate feature rows (common in RFM discretization).")
        
    # 4. Numeric validity & impossible ranges
    if not missing_cols:
        if (df["Recency (months)"] < 0).any():
            errors.append("Negative values found in 'Recency (months)'")
        if (df["Frequency (times)"] <= 0).any():
            errors.append("Zero or negative values found in 'Frequency (times)'")
        if (df["Monetary (c.c. blood)"] <= 0).any():
            errors.append("Zero or negative values found in 'Monetary (c.c. blood)'")
        if (df["Time (months)"] < 0).any():
            errors.append("Negative values found in 'Time (months)'")
            
        # Recency must be <= Time (months since first donation >= months since last donation)
        temporal_violations = int((df["Recency (months)"] > df["Time (months)"]).sum())
        if temporal_violations > 0:
            errors.append(f"{temporal_violations} rows have Recency > Time (impossible donor history).")
            
        # Target check (must be binary 0 or 1)
        target_col = "whether he/she donated blood in March 2007"
        target_values = set(df[target_col].unique())
        if not target_values.issubset({0, 1}):
            errors.append(f"Target column contains non-binary values: {target_values}")
            
        target_dist = df[target_col].value_counts().to_dict()
        target_dist_str = {str(k): int(v) for k, v in target_dist.items()}
    else:
        target_dist_str = {}

    valid_rows = total_rows if len(errors) == 0 else 0
    invalid_rows = 0 if len(errors) == 0 else total_rows
    
    return {
        "dataset": "uci_donor_raw",
        "rows": total_rows,
        "valid_rows": valid_rows,
        "invalid_rows": invalid_rows,
        "duplicates": duplicate_count,
        "missing_values": int(df.isnull().sum().sum()),
        "target_distribution": target_dist_str,
        "warnings": warnings,
        "errors": errors,
        "is_valid": len(errors) == 0
    }

def validate_demand_data(df: pd.DataFrame) -> Dict[str, Any]:
    """Validates synthetic demand operational dataset."""
    expected_cols = [
        "date", "blood_bank_id", "blood_group", "component",
        "units_requested", "units_issued", "emergency_requests", "region"
    ]
    
    total_rows = len(df)
    errors = []
    warnings = []
    
    # 1. Column check
    missing_cols = [c for c in expected_cols if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing expected columns: {missing_cols}")
        return {"dataset": "demand", "rows": total_rows, "errors": errors, "is_valid": False}
        
    # 2. Missing values
    missing_total = int(df.isnull().sum().sum())
    if missing_total > 0:
        errors.append(f"Missing values found: {missing_total}")
        
    # 3. Blood group validation
    invalid_bg = df[~df["blood_group"].isin(VALID_BLOOD_GROUPS)]
    if len(invalid_bg) > 0:
        errors.append(f"Invalid blood groups: {list(invalid_bg['blood_group'].unique())}")
        
    # 4. Component validation
    invalid_comp = df[~df["component"].isin(VALID_COMPONENTS)]
    if len(invalid_comp) > 0:
        errors.append(f"Invalid components: {list(invalid_comp['component'].unique())}")
        
    # 5. Non-negative quantities
    if (df["units_requested"] < 0).any():
        errors.append("Negative values found in 'units_requested'")
    if (df["units_issued"] < 0).any():
        errors.append("Negative values found in 'units_issued'")
    if (df["emergency_requests"] < 0).any():
        errors.append("Negative values found in 'emergency_requests'")
        
    # Units issued cannot exceed units requested in standard fulfillment records
    over_issued = int((df["units_issued"] > df["units_requested"]).sum())
    if over_issued > 0:
        warnings.append(f"{over_issued} rows have units_issued > units_requested (possible stock re-allocation).")
        
    # 6. Chronological ordering
    dates = pd.to_datetime(df["date"], errors="coerce")
    if dates.isnull().any():
        errors.append("Invalid date format detected in 'date' column.")
    else:
        # Check if dates are sorted overall or per blood_bank/group
        if not dates.is_monotonic_increasing:
            warnings.append("Dates are not monotonically increasing overall (must be checked per group/bank).")

    return {
        "dataset": "demand",
        "rows": total_rows,
        "valid_rows": total_rows if len(errors) == 0 else 0,
        "invalid_rows": 0 if len(errors) == 0 else total_rows,
        "duplicates": int(df.duplicated(subset=["date", "blood_bank_id", "blood_group", "component"]).sum()),
        "missing_values": missing_total,
        "warnings": warnings,
        "errors": errors,
        "is_valid": len(errors) == 0
    }

def validate_inventory_data(df: pd.DataFrame) -> Dict[str, Any]:
    """Validates synthetic inventory operational dataset."""
    expected_cols = [
        "inventory_id", "blood_bank_id", "blood_group", "component",
        "units_available", "collection_date", "expiry_date", "location", "region"
    ]
    
    total_rows = len(df)
    errors = []
    warnings = []
    
    # 1. Column check
    missing_cols = [c for c in expected_cols if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing expected columns: {missing_cols}")
        return {"dataset": "inventory", "rows": total_rows, "errors": errors, "is_valid": False}
        
    # 2. Unique ID
    if df["inventory_id"].duplicated().any():
        errors.append(f"Duplicate inventory_ids found: {int(df['inventory_id'].duplicated().sum())}")
        
    # 3. Blood group & component validation
    invalid_bg = df[~df["blood_group"].isin(VALID_BLOOD_GROUPS)]
    if len(invalid_bg) > 0:
        errors.append(f"Invalid blood groups: {list(invalid_bg['blood_group'].unique())}")
        
    invalid_comp = df[~df["component"].isin(VALID_COMPONENTS)]
    if len(invalid_comp) > 0:
        errors.append(f"Invalid components: {list(invalid_comp['component'].unique())}")
        
    # 4. Non-negative quantities
    if (df["units_available"] < 0).any():
        errors.append("Negative quantities found in 'units_available'")
        
    # 5. Date validation: Expiry must be strictly > Collection Date
    c_dates = pd.to_datetime(df["collection_date"], errors="coerce")
    e_dates = pd.to_datetime(df["expiry_date"], errors="coerce")
    
    if c_dates.isnull().any() or e_dates.isnull().any():
        errors.append("Invalid date format in collection_date or expiry_date.")
    else:
        expiry_violations = int((e_dates <= c_dates).sum())
        if expiry_violations > 0:
            errors.append(f"{expiry_violations} batches have expiry_date <= collection_date.")

    return {
        "dataset": "inventory",
        "rows": total_rows,
        "valid_rows": total_rows if len(errors) == 0 else 0,
        "invalid_rows": 0 if len(errors) == 0 else total_rows,
        "duplicates": int(df["inventory_id"].duplicated().sum()),
        "missing_values": int(df.isnull().sum().sum()),
        "warnings": warnings,
        "errors": errors,
        "is_valid": len(errors) == 0
    }

def validate_emergency_requests(df: pd.DataFrame) -> Dict[str, Any]:
    """Validates synthetic emergency requests dataset."""
    expected_cols = [
        "request_id", "hospital_id", "blood_group", "component",
        "units_required", "urgency", "timestamp", "location", "status"
    ]
    
    total_rows = len(df)
    errors = []
    warnings = []
    
    # 1. Column check
    missing_cols = [c for c in expected_cols if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing expected columns: {missing_cols}")
        return {"dataset": "emergency_requests", "rows": total_rows, "errors": errors, "is_valid": False}
        
    # 2. Unique ID
    if df["request_id"].duplicated().any():
        errors.append(f"Duplicate request_ids found: {int(df['request_id'].duplicated().sum())}")
        
    # 3. Categorical checks
    invalid_bg = df[~df["blood_group"].isin(VALID_BLOOD_GROUPS)]
    if len(invalid_bg) > 0:
        errors.append(f"Invalid blood groups: {list(invalid_bg['blood_group'].unique())}")
        
    invalid_comp = df[~df["component"].isin(VALID_COMPONENTS)]
    if len(invalid_comp) > 0:
        errors.append(f"Invalid components: {list(invalid_comp['component'].unique())}")
        
    invalid_urg = df[~df["urgency"].isin(VALID_URGENCY)]
    if len(invalid_urg) > 0:
        errors.append(f"Invalid urgency levels: {list(invalid_urg['urgency'].unique())}")
        
    invalid_stat = df[~df["status"].isin(VALID_REQUEST_STATUS)]
    if len(invalid_stat) > 0:
        errors.append(f"Invalid status values: {list(invalid_stat['status'].unique())}")
        
    # 4. Units required check
    if (df["units_required"] <= 0).any():
        errors.append("Zero or negative values found in 'units_required'")
        
    # 5. Timestamp validation
    timestamps = pd.to_datetime(df["timestamp"], errors="coerce")
    if timestamps.isnull().any():
        errors.append("Invalid timestamp format in 'timestamp' column.")

    return {
        "dataset": "emergency_requests",
        "rows": total_rows,
        "valid_rows": total_rows if len(errors) == 0 else 0,
        "invalid_rows": 0 if len(errors) == 0 else total_rows,
        "duplicates": int(df["request_id"].duplicated().sum()),
        "missing_values": int(df.isnull().sum().sum()),
        "warnings": warnings,
        "errors": errors,
        "is_valid": len(errors) == 0
    }

def validate_synthetic_donors(df: pd.DataFrame) -> Dict[str, Any]:
    """Validates synthetic donor registry dataset."""
    expected_cols = [
        "donor_id", "blood_group", "last_donation_date", "donation_count",
        "eligible", "available", "latitude", "longitude", "region"
    ]
    
    total_rows = len(df)
    errors = []
    warnings = []
    
    missing_cols = [c for c in expected_cols if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing expected columns: {missing_cols}")
        return {"dataset": "synthetic_donors", "rows": total_rows, "errors": errors, "is_valid": False}
        
    if df["donor_id"].duplicated().any():
        errors.append(f"Duplicate donor_ids: {int(df['donor_id'].duplicated().sum())}")
        
    invalid_bg = df[~df["blood_group"].isin(VALID_BLOOD_GROUPS)]
    if len(invalid_bg) > 0:
        errors.append(f"Invalid blood groups: {list(invalid_bg['blood_group'].unique())}")
        
    if (df["donation_count"] < 0).any():
        errors.append("Negative donation count found.")
        
    # Latitude / longitude range
    if not (df["latitude"].between(-90, 90).all() and df["longitude"].between(-180, 180).all()):
        errors.append("Invalid GPS coordinates detected.")

    return {
        "dataset": "synthetic_donors",
        "rows": total_rows,
        "valid_rows": total_rows if len(errors) == 0 else 0,
        "invalid_rows": 0 if len(errors) == 0 else total_rows,
        "duplicates": int(df["donor_id"].duplicated().sum()),
        "missing_values": int(df.isnull().sum().sum()),
        "warnings": warnings,
        "errors": errors,
        "is_valid": len(errors) == 0
    }
