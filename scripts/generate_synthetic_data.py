"""
Deterministic Synthetic Operational Data Generator for LIFELINK AI.

Generates realistic, scientifically correlated synthetic operational datasets:
- data/synthetic/demand.csv (Historical multi-hospital demand time series)
- data/synthetic/inventory.csv (Blood bank stock batches with shelf-life dynamics)
- data/synthetic/emergency_requests.csv (Emergency triage tickets)
- data/synthetic/donors.csv (Synthetic donor registry for demonstration)

All generations use a fixed random seed for 100% reproducibility.
"""

import os
import json
import datetime
import numpy as np
import pandas as pd

RANDOM_SEED = 42
SYNTHETIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "synthetic"))

BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
# ABO/Rh demographic population distribution weights (realistic distribution)
BLOOD_GROUP_WEIGHTS = {
    "O+": 0.38,
    "A+": 0.28,
    "B+": 0.22,
    "AB+": 0.06,
    "O-": 0.025,
    "A-": 0.015,
    "B-": 0.015,
    "AB-": 0.005
}

COMPONENTS = ["Whole Blood", "PRBC", "Platelets", "FFP"]
COMPONENT_SHELF_LIFE_DAYS = {
    "Whole Blood": 35,
    "PRBC": 42,
    "Platelets": 5,
    "FFP": 365
}

BLOOD_BANKS = [
    {"id": "BB-001", "name": "Metro Central Blood Bank", "region": "North", "lat": 28.6139, "lon": 77.2090},
    {"id": "BB-002", "name": "City Trauma Blood Center", "region": "South", "lat": 28.5355, "lon": 77.2600},
    {"id": "BB-003", "name": "Suburban LifeBank", "region": "East", "lat": 28.6280, "lon": 77.3000},
    {"id": "BB-004", "name": "Apex Regional Blood Center", "region": "West", "lat": 28.6500, "lon": 77.1200},
]

HOSPITALS = [
    {"id": "HOSP-101", "name": "Metro General Hospital", "region": "North", "lat": 28.6200, "lon": 77.2100},
    {"id": "HOSP-102", "name": "St. Jude Trauma Care", "region": "South", "lat": 28.5400, "lon": 77.2650},
    {"id": "HOSP-103", "name": "Children's & Specialty Hospital", "region": "East", "lat": 28.6300, "lon": 77.3100},
    {"id": "HOSP-104", "name": "West District General", "region": "West", "lat": 28.6550, "lon": 77.1250},
    {"id": "HOSP-105", "name": "Apex Surgical Center", "region": "North", "lat": 28.6150, "lon": 77.2250},
]

def generate_demand_data(start_date="2024-01-01", end_date="2025-12-31") -> pd.DataFrame:
    """Generates synthetic daily operational blood demand with temporal patterns."""
    np.random.seed(RANDOM_SEED)
    
    dates = pd.date_range(start=start_date, end=end_date, freq="D")
    records = []
    
    for dt in dates:
        day_of_week = dt.weekday() # 0 = Monday, 6 = Sunday
        month = dt.month
        day_of_year = dt.dayofyear
        
        # Temporal multipliers
        # 1. Day of week: Surgeries Tues/Thurs (peak), weekends lower routine demand
        dow_factor = 1.0
        if day_of_week in [1, 3]:  # Tuesday, Thursday
            dow_factor = 1.25
        elif day_of_week in [5, 6]:  # Weekend
            dow_factor = 0.80
            
        # 2. Seasonality: July-September monsoon surge (Platelet surge for vector-borne diseases)
        monsoon_platelet_surge = 1.6 if month in [7, 8, 9] else 1.0
        
        # 3. Holiday / End of year dip in routine elective requests
        holiday_factor = 0.85 if month == 12 and dt.day > 20 else 1.0
        
        # 4. Long-term trend (minor annual growth)
        trend_factor = 1.0 + (day_of_year / 365.0) * 0.05
        
        for bb in BLOOD_BANKS:
            region = bb["region"]
            bb_id = bb["id"]
            
            for bg in BLOOD_GROUPS:
                bg_prevalence = BLOOD_GROUP_WEIGHTS[bg]
                
                for comp in COMPONENTS:
                    base_rate = 15.0 * bg_prevalence
                    if comp == "PRBC":
                        base_rate *= 1.8
                    elif comp == "Platelets":
                        base_rate *= 1.0 * monsoon_platelet_surge
                    elif comp == "FFP":
                        base_rate *= 0.7
                    elif comp == "Whole Blood":
                        base_rate *= 0.5
                        
                    # Calculate expected demand with noise
                    expected_units = base_rate * dow_factor * holiday_factor * trend_factor
                    
                    # Random Poisson shock (trauma emergency spike ~ 2% chance per day/facility)
                    is_shock = np.random.rand() < 0.02
                    shock_units = np.random.poisson(12) if is_shock else 0
                    
                    units_requested = int(np.random.poisson(max(1.0, expected_units)) + shock_units)
                    
                    # Emergency requests fraction
                    if is_shock:
                        emergency_count = int(np.random.randint(1, 4))
                    else:
                        emergency_count = int(np.random.choice([0, 0, 0, 1], p=[0.75, 0.15, 0.08, 0.02]))
                        
                    # Fulfillment rate (between 85% and 100% depending on supply)
                    fulfillment_rate = np.random.uniform(0.88, 1.0)
                    units_issued = int(min(units_requested, round(units_requested * fulfillment_rate)))
                    
                    records.append({
                        "date": dt.strftime("%Y-%m-%d"),
                        "blood_bank_id": bb_id,
                        "blood_group": bg,
                        "component": comp,
                        "units_requested": units_requested,
                        "units_issued": units_issued,
                        "emergency_requests": emergency_count,
                        "region": region
                    })
                    
    df = pd.DataFrame(records)
    # Sort chronologically
    df["date_dt"] = pd.to_datetime(df["date"])
    df = df.sort_values(by=["date_dt", "blood_bank_id", "blood_group", "component"]).drop(columns=["date_dt"])
    return df

def generate_inventory_data(ref_date_str="2026-03-01") -> pd.DataFrame:
    """Generates synthetic snapshot of blood bank inventory with shelf-life batches."""
    np.random.seed(RANDOM_SEED + 1)
    ref_date = datetime.datetime.strptime(ref_date_str, "%Y-%m-%d").date()
    
    records = []
    inv_counter = 1
    
    for bb in BLOOD_BANKS:
        for bg in BLOOD_GROUPS:
            bg_weight = BLOOD_GROUP_WEIGHTS[bg]
            for comp in COMPONENTS:
                shelf_life = COMPONENT_SHELF_LIFE_DAYS[comp]
                
                # Number of batches currently in stock for this combination
                num_batches = np.random.randint(2, 6)
                
                for _ in range(num_batches):
                    # Collection date randomly within valid shelf-life window
                    # Ensure some batches are near expiry to test FEFO/warning agents
                    age_days = int(np.random.randint(1, shelf_life))
                    collection_date = ref_date - datetime.timedelta(days=age_days)
                    expiry_date = collection_date + datetime.timedelta(days=shelf_life)
                    
                    # Units available in this batch
                    base_units = int(np.random.randint(2, 25) * (bg_weight * 3.0 + 0.5))
                    units_available = max(1, base_units)
                    
                    records.append({
                        "inventory_id": f"INV-{inv_counter:06d}",
                        "blood_bank_id": bb["id"],
                        "blood_group": bg,
                        "component": comp,
                        "units_available": units_available,
                        "collection_date": collection_date.strftime("%Y-%m-%d"),
                        "expiry_date": expiry_date.strftime("%Y-%m-%d"),
                        "location": f"{bb['lat']:.4f},{bb['lon']:.4f}",
                        "region": bb["region"]
                    })
                    inv_counter += 1
                    
    return pd.DataFrame(records)

def generate_emergency_requests(num_records=500, start_date="2026-01-01", end_date="2026-03-15") -> pd.DataFrame:
    """Generates synthetic emergency blood requests triage tickets."""
    np.random.seed(RANDOM_SEED + 2)
    
    start_dt = datetime.datetime.strptime(start_date, "%Y-%m-%d")
    end_dt = datetime.datetime.strptime(end_date, "%Y-%m-%d")
    delta_seconds = int((end_dt - start_dt).total_seconds())
    
    urgency_choices = ["Normal", "Urgent", "Critical"]
    urgency_weights = [0.45, 0.35, 0.20]
    
    status_choices = ["Approved", "Dispatched", "Fulfilled", "Recommended", "Evaluating", "Cancelled"]
    status_weights = [0.35, 0.25, 0.20, 0.10, 0.05, 0.05]
    
    records = []
    
    for i in range(1, num_records + 1):
        random_sec = int(np.random.randint(0, delta_seconds))
        ts = start_dt + datetime.timedelta(seconds=random_sec)
        
        hosp = np.random.choice(HOSPITALS)
        bg = np.random.choice(BLOOD_GROUPS, p=[BLOOD_GROUP_WEIGHTS[g] for g in BLOOD_GROUPS])
        comp = np.random.choice(COMPONENTS, p=[0.15, 0.55, 0.20, 0.10])
        
        urgency = np.random.choice(urgency_choices, p=urgency_weights)
        if urgency == "Critical":
            units = int(np.random.randint(4, 10))
        elif urgency == "Urgent":
            units = int(np.random.randint(2, 6))
        else:
            units = int(np.random.randint(1, 4))
            
        status = np.random.choice(status_choices, p=status_weights)
        
        records.append({
            "request_id": f"EMERG-{i:05d}",
            "hospital_id": hosp["id"],
            "blood_group": bg,
            "component": comp,
            "units_required": units,
            "urgency": urgency,
            "timestamp": ts.strftime("%Y-%m-%d %H:%M:%S"),
            "location": f"{hosp['lat']:.4f},{hosp['lon']:.4f}",
            "status": status
        })
        
    df = pd.DataFrame(records)
    # Sort chronologically by timestamp
    df["ts_dt"] = pd.to_datetime(df["timestamp"])
    df = df.sort_values(by="ts_dt").drop(columns=["ts_dt"])
    return df

def generate_synthetic_donors(num_donors=1000, ref_date_str="2026-03-01") -> pd.DataFrame:
    """Generates synthetic donor registry with approximate locations."""
    np.random.seed(RANDOM_SEED + 3)
    ref_date = datetime.datetime.strptime(ref_date_str, "%Y-%m-%d").date()
    
    records = []
    regions = ["North", "South", "East", "West"]
    
    for i in range(1, num_donors + 1):
        bg = np.random.choice(BLOOD_GROUPS, p=[BLOOD_GROUP_WEIGHTS[g] for g in BLOOD_GROUPS])
        donation_count = int(np.random.negative_binomial(2, 0.3) + 1)
        
        # Days since last donation
        days_since = int(np.random.randint(15, 400))
        last_donation = ref_date - datetime.timedelta(days=days_since)
        
        # Deterministic illustrative eligibility: whole blood interval >= 56 days
        is_eligible = bool(days_since >= 56 and np.random.rand() > 0.10)
        is_available = bool(is_eligible and np.random.rand() > 0.20)
        
        # Approximate GPS coordinates centered around regional hubs (synthetic jitter)
        region = np.random.choice(regions)
        lat_base = 28.6139 + np.random.uniform(-0.15, 0.15)
        lon_base = 77.2090 + np.random.uniform(-0.15, 0.15)
        
        records.append({
            "donor_id": f"DNR-{i:06d}",
            "blood_group": bg,
            "last_donation_date": last_donation.strftime("%Y-%m-%d"),
            "donation_count": donation_count,
            "eligible": is_eligible,
            "available": is_available,
            "latitude": round(lat_base, 5),
            "longitude": round(lon_base, 5),
            "region": region
        })
        
    return pd.DataFrame(records)

def generate_all() -> dict:
    os.makedirs(SYNTHETIC_DIR, exist_ok=True)
    
    print("[Synthetic Gen] Generating demand dataset...")
    df_demand = generate_demand_data()
    demand_path = os.path.join(SYNTHETIC_DIR, "demand.csv")
    df_demand.to_csv(demand_path, index=False)
    
    print("[Synthetic Gen] Generating inventory dataset...")
    df_inv = generate_inventory_data()
    inv_path = os.path.join(SYNTHETIC_DIR, "inventory.csv")
    df_inv.to_csv(inv_path, index=False)
    
    print("[Synthetic Gen] Generating emergency requests...")
    df_emerg = generate_emergency_requests()
    emerg_path = os.path.join(SYNTHETIC_DIR, "emergency_requests.csv")
    df_emerg.to_csv(emerg_path, index=False)
    
    print("[Synthetic Gen] Generating synthetic donors...")
    df_donors = generate_synthetic_donors()
    donors_path = os.path.join(SYNTHETIC_DIR, "donors.csv")
    df_donors.to_csv(donors_path, index=False)
    
    metadata = {
        "dataset_name": "LIFELINK AI Synthetic Operational Suite",
        "dataset_version": "1.0.0",
        "schema_version": "1.0.0",
        "generation_timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "random_seed": RANDOM_SEED,
        "is_synthetic": True,
        "demonstration_notice": "SYNTHETIC OPERATIONAL DATA for prototype demonstration only. NOT actual hospital statistics.",
        "files": {
            "demand": {
                "file": "demand.csv",
                "rows": len(df_demand),
                "columns": list(df_demand.columns)
            },
            "inventory": {
                "file": "inventory.csv",
                "rows": len(df_inv),
                "columns": list(df_inv.columns)
            },
            "emergency_requests": {
                "file": "emergency_requests.csv",
                "rows": len(df_emerg),
                "columns": list(df_emerg.columns)
            },
            "donors": {
                "file": "donors.csv",
                "rows": len(df_donors),
                "columns": list(df_donors.columns)
            }
        }
    }
    
    meta_path = os.path.join(SYNTHETIC_DIR, "metadata.json")
    with open(meta_path, "w") as f:
        json.dump(metadata, f, indent=2)
        
    print(f"[Synthetic Gen] Successfully generated all synthetic datasets with seed {RANDOM_SEED}.")
    return metadata

if __name__ == "__main__":
    generate_all()
