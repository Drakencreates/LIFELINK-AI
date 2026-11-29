# LIFELINK AI — DATA DICTIONARY

> **Status:** Phase 1 Baseline  
> **Schema Version:** 1.0.0  
> **Classification Standard:** REAL (UCI), SYNTHETIC (Operational Demonstration), DERIVED (Engineered Features)

---

## 1. Raw Donor Dataset (`data/raw/blood_transfusion.csv`)
- **Dataset Class:** REAL (UCI Machine Learning Repository)
- **Domain Scope:** Donor Return Propensity Prediction only.

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Recency (months)` | Integer | Months since the donor's last donation | `2` | $\ge 0$ | No |
| `Frequency (times)` | Integer | Total number of lifetime donations by the donor | `50` | $\ge 1$ | No |
| `Monetary (c.c. blood)` | Integer | Total volume of blood donated in cubic centimeters | `12500` | $\ge 250$ ($250 \times Frequency$) | No |
| `Time (months)` | Integer | Months since the donor's first donation | `98` | $\ge Recency$ | No |
| `whether he/she donated blood in March 2007` | Integer | Binary target indicating donation in target window | `1` | `0` (No), `1` (Yes) | No |

---

## 2. Processed Donor Features (`data/processed/donor_features.csv`)
- **Dataset Class:** DERIVED

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `recency_months` | Float | Standardized numeric months since last donation | `2.0` | $[0, \infty)$ | No |
| `frequency_times` | Float | Standardized numeric total donations | `50.0` | $[1, \infty)$ | No |
| `monetary_cc` | Float | Lifetime volume donated in c.c. | `12500.0` | $[250, \infty)$ | No |
| `time_months` | Float | Months since first donation | `98.0` | $[0, \infty)$ | No |
| `donation_regularity` | Float | Frequency per tenure month: $Frequency / (Time + 1)$ | `0.505` | $[0, \infty)$ | No |
| `recency_to_time_ratio` | Float | Proportion of lifetime elapsed since last donation | `0.0202` | $[0, 1]$ | No |
| `recency_log` | Float | Log-transformed recency: $\log(1 + Recency)$ | `1.0986` | $[0, \infty)$ | No |
| `frequency_log` | Float | Log-transformed frequency: $\log(1 + Frequency)$ | `3.9318` | $[0, \infty)$ | No |
| `monetary_log` | Float | Log-transformed monetary volume | `9.4335` | $[0, \infty)$ | No |
| `time_log` | Float | Log-transformed donor tenure | `4.5951` | $[0, \infty)$ | No |
| `recency_months_zscore` | Float | Z-score standardized recency $(\mu=0, \sigma=1)$ | `-0.928` | $(-\infty, \infty)$ | No |
| `frequency_times_zscore` | Float | Z-score standardized frequency | `7.628` | $(-\infty, \infty)$ | No |
| `monetary_cc_zscore` | Float | Z-score standardized monetary volume | `7.628` | $(-\infty, \infty)$ | No |
| `time_months_zscore` | Float | Z-score standardized donor tenure | `2.615` | $(-\infty, \infty)$ | No |
| `target_donated` | Integer | Binary target class | `1` | `0`, `1` | No |

---

## 3. Synthetic Demand Time Series (`data/synthetic/demand.csv`)
- **Dataset Class:** SYNTHETIC OPERATIONAL DATA (Prototype Demonstration Only)

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `date` | String (ISO) | Calendar date of aggregated demand log | `2024-01-01` | `YYYY-MM-DD` | No |
| `blood_bank_id` | String | Unique identifier of managing blood bank | `BB-001` | `BB-001` to `BB-004` | No |
| `blood_group` | String | Standard ABO/Rh blood classification | `O+` | `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-` | No |
| `component` | String | Blood component fraction | `PRBC` | `Whole Blood`, `PRBC`, `Platelets`, `FFP` | No |
| `units_requested` | Integer | Total units requested by area hospitals | `18` | $\ge 0$ | No |
| `units_issued` | Integer | Total units successfully fulfilled | `17` | $0 \le units\_issued \le units\_requested$ | No |
| `emergency_requests` | Integer | Number of emergency/STAT requests | `1` | $\ge 0$ | No |
| `region` | String | Geographic operational zone | `North` | `North`, `South`, `East`, `West` | No |

---

## 4. Synthetic Inventory Batches (`data/synthetic/inventory.csv`)
- **Dataset Class:** SYNTHETIC OPERATIONAL DATA (Prototype Demonstration Only)

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `inventory_id` | String | Unique stock batch identifier | `INV-000001` | `INV-XXXXXX` | No |
| `blood_bank_id` | String | Facility holding the inventory batch | `BB-001` | `BB-001` to `BB-004` | No |
| `blood_group` | String | Blood group | `A+` | Standard 8 ABO/Rh categories | No |
| `component` | String | Blood component fraction | `Platelets` | `Whole Blood`, `PRBC`, `Platelets`, `FFP` | No |
| `units_available` | Integer | Unreserved physical units in batch | `14` | $\ge 0$ | No |
| `collection_date` | String (ISO) | Date blood was collected/processed | `2026-02-27` | `YYYY-MM-DD` | No |
| `expiry_date` | String (ISO) | Batch expiration deadline | `2026-03-04` | $expiry\_date > collection\_date$ | No |
| `location` | String | Approximate GPS coordinates (lat,lon) | `28.6139,77.2090` | Valid lat/lon format | No |
| `region` | String | Geographic sector | `North` | `North`, `South`, `East`, `West` | No |

---

## 5. Synthetic Emergency Requests (`data/synthetic/emergency_requests.csv`)
- **Dataset Class:** SYNTHETIC OPERATIONAL DATA (Prototype Demonstration Only)

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `request_id` | String | Unique emergency ticket ID | `EMERG-00001` | `EMERG-XXXXX` | No |
| `hospital_id` | String | Originating clinical facility | `HOSP-101` | `HOSP-101` to `HOSP-105` | No |
| `blood_group` | String | Required patient blood group | `O-` | Standard 8 ABO/Rh categories | No |
| `component` | String | Required component type | `PRBC` | Valid 4 components | No |
| `units_required` | Integer | Number of units required immediately | `6` | $\ge 1$ | No |
| `urgency` | String | Clinical urgency triage classification | `Critical` | `Normal`, `Urgent`, `Critical` | No |
| `timestamp` | String (ISO) | Timestamp of emergency request dispatch | `2026-01-01 14:22:10` | `YYYY-MM-DD HH:MM:SS` | No |
| `location` | String | Approximate hospital GPS coordinates | `28.6200,77.2100` | Valid lat/lon format | No |
| `status` | String | Operational lifecycle status | `Approved` | `Pending`, `Evaluating`, `Recommended`, `Approved`, `Dispatched`, `Fulfilled`, `Cancelled` | No |

---

## 6. Synthetic Donor Registry (`data/synthetic/donors.csv`)
- **Dataset Class:** SYNTHETIC OPERATIONAL DATA (Prototype Demonstration Only)

| Field Name | Type | Description | Example | Allowed Values / Range | Sensitive / PII |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `donor_id` | String | Synthetic unique donor identifier | `DNR-000001` | `DNR-XXXXXX` | No |
| `blood_group` | String | Donor blood classification | `B+` | Standard 8 ABO/Rh categories | No |
| `last_donation_date` | String (ISO) | Date of most recent donation | `2025-11-15` | `YYYY-MM-DD` | No |
| `donation_count` | Integer | Total historic lifetime donations | `4` | $\ge 0$ | No |
| `eligible` | Boolean | Illustrative prototype eligibility status | `True` | `True`, `False` | No (Demonstration only) |
| `available` | Boolean | Current contact availability flag | `True` | `True`, `False` | No |
| `latitude` | Float | Approximate geographic latitude | `28.62105` | $[-90, 90]$ | No (Synthetic jitter) |
| `longitude` | Float | Approximate geographic longitude | `77.21450` | $[-180, 180]$ | No (Synthetic jitter) |
| `region` | String | Operational district | `North` | `North`, `South`, `East`, `West` | No |
