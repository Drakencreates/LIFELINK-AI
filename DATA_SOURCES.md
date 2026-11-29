# LIFELINK AI — DATA SOURCES & CLASSIFICATION SPECIFICATION

> **Status:** Phase 1 Operational Baseline  
> **Classification Standard:** REAL DATA, SYNTHETIC DATA, DERIVED DATA  
> **Integrity Rule:** Datasets must be used strictly for their verified domain. Operational demand data must never be confused with donor return data.

---

## 1. Data Classification Overview

| Category | Dataset Name | Path | Origin | Purpose / Scope |
| :--- | :--- | :--- | :--- | :--- |
| **REAL DATA** | UCI Blood Transfusion Service Center | `data/raw/blood_transfusion.csv` | UCI Machine Learning Repository (Taiwan Donor Center) | **Exclusively** for Donor Return Propensity ML models. |
| **DERIVED DATA** | Engineered Donor Feature Matrix | `data/processed/donor_features.csv` | Feature transformation pipeline (`engineer_donor_features.py`) | Scaled & normalized features for binary classification models. |
| **DERIVED DATA** | Chronological Demand Splits | `data/processed/demand_splits/` | Chronological split utility (`split_demand_data.py`) | Train (`train.csv`), Val (`val.csv`), Test (`test.csv`) time-series partitions. |
| **SYNTHETIC DATA** | Operational Demand Time Series | `data/synthetic/demand.csv` | Stochastic demand generator (`generate_synthetic_data.py`) | Multi-hospital daily unit requests for time-series forecasting. |
| **SYNTHETIC DATA** | Blood Bank Inventory Batches | `data/synthetic/inventory.csv` | Synthetic batch generator | Real-time shelf-life & FEFO inventory optimization demo. |
| **SYNTHETIC DATA** | Emergency Triage Tickets | `data/synthetic/emergency_requests.csv`| Synthetic emergency generator | Multi-agent rapid emergency response & compatibility demo. |
| **SYNTHETIC DATA** | Synthetic Donor Registry | `data/synthetic/donors.csv` | Synthetic donor generator | Geocoded donor mobilization & outreach demo. |

---

## 2. Real Data: UCI Blood Transfusion Service Center Dataset
- **Source:** UCI Machine Learning Repository (`https://archive.ics.uci.edu/dataset/176/blood+transfusion+service+center`)
- **Raw File:** `data/raw/blood_transfusion.csv`
- **Integrity SHA-256:** `96c8e1091b9c037bcaf25a19b24b49d07771cd88689ffd273e056e9e8845ffe7`
- **Total Rows:** 748 records.
- **Original Features:**
  1. `Recency (months)`: Months since last donation.
  2. `Frequency (times)`: Total number of donations.
  3. `Monetary (c.c. blood)`: Total blood donated in c.c. ($250 \times Frequency$).
  4. `Time (months)`: Months since first donation.
  5. `whether he/she donated blood in March 2007`: Binary target label ($0 = \text{No}, 1 = \text{Yes}$).
- **CRITICAL BOUNDARY:**
  - **NOT** hospital inventory stock data.
  - **NOT** patient blood demand data.
  - **NOT** real-time blood bank operational transactions.

---

## 3. Synthetic Operational Data: Lifelink AI Operational Suite
- **Classification:** **Labelled Synthetic Operational Data** (Simulated Healthcare & Blood Bank Operations).
- **Generator Seed:** Deterministic `RANDOM_SEED = 42`.
- **Properties Engineered:**
  1. **Temporal Seasonality & Day-of-Week Cycles:** Tuesday/Thursday elective surgery peaks, weekend volume changes, July–Sept monsoon platelet spikes.
  2. **ABO/Rh Natural Demographics:** O+ (38%), A+ (28%), B+ (22%), AB+ (6%), O- (2.5%), A- (1.5%), B- (1.5%), AB- (0.5%).
  3. **Multi-Facility Network:** 4 Blood Banks (`BB-001` to `BB-004`) and 5 Hospitals (`HOSP-101` to `HOSP-105`) across North, South, East, and West regions.
  4. **Component Shelf-Life Limits:** Whole Blood (35 days), PRBC (42 days), Platelets (5 days), FFP (365 days).
  5. **Emergency Triage:** Normal, Urgent, and Critical emergency requests with timestamps and lifecycle statuses.

---

## 4. Data Governance & Privacy Invariants

1. **Zero PII Exposure:** Synthetic donor registers use synthetic random identifiers (`DNR-XXXXXX`) and jittered approximate coordinates.
2. **Deterministic Partitioning:** Chronological splits guarantee zero temporal overlap between training, validation, and testing sets.
3. **Traceability:** Every data artifact is accompanied by a structured JSON metadata descriptor documenting row counts, hashes, and schema versions.
