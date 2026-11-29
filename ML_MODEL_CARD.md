# LIFELINK AI — MACHINE LEARNING MODEL CARDS

> **Status:** Phase 2 Benchmark Baseline  
> **Safety Disclaimer:** The models documented herein are components of a **prototype decision-support system**. They have **NOT** undergone clinical trial certification or regulatory healthcare device clearance. They must **NEVER** be used to make unreviewed, automated medical triage or emergency blood dispatch decisions.

---

## Model Card 1: Donor Return Propensity Classifier (`donor_return_random_forest_v1`)

### 1. Model Overview
- **Model Identifier:** `donor_return_random_forest_v1`
- **Model Version:** `1.0.0`
- **Model Architecture:** Random Forest Classifier (`n_estimators=100`, `max_depth=4`, `min_samples_split=5`, `class_weight="balanced"`, `random_state=42`)
- **Status:** `VALIDATED` (Selected Production Candidate for Donor Mobilization Intelligence)
- **Artifact Path:** `models/saved/donor_return_random_forest_v1.joblib`

### 2. Intended Use & Scope
- **Intended Use:** Ranks eligible blood donors by their historical propensity to respond to donation mobilization drives, helping blood banks prioritize outreach campaigns and avoid donor fatigue.
- **Out-of-Scope Use:**
  - Must **NOT** be used to determine medical donor eligibility (which is strictly governed by deterministic clinical rules).
  - Must **NOT** be used to predict hospital blood demand or blood bank inventory levels.

### 3. Training & Evaluation Data
- **Dataset:** Processed UCI Blood Transfusion Service Center Dataset (`data/processed/donor_features.csv`).
- **Target Feature:** `target_donated` (Binary: 1 = donated in target month, 0 = did not donate).
- **Class Distribution:** Total = 748 records. Positive = 178 (23.80%), Negative = 570 (76.20%).
- **Split Protocol:** Stratified Partitioning (Train: 522 samples / 70%, Validation: 113 samples / 15%, Test: 113 samples / 15%).

### 4. Input Features
1. `recency_months`: Months since last donation.
2. `frequency_times`: Lifetime donation count.
3. `time_months`: Donor tenure duration in months.
4. `donation_regularity`: Engineered ratio $Frequency / (Time + 1)$.
5. `recency_to_time_ratio`: Engineered ratio $Recency / (Time + 1)$.
6. `recency_log`, `frequency_log`, `time_log`: Log-transformed RFM features.

### 5. Measured Performance Benchmarks
- **Validation Metrics (Model Selection):**
  - **ROC-AUC:** `0.7405`
  - **F1-Score:** `0.5000`
  - **Recall:** `0.6667`
  - **Precision:** `0.4000`
- **Test Set Evaluation (Unbiased Benchmark):**
  - **ROC-AUC:** `0.7450`
  - **F1-Score:** `0.5333`
  - **Recall (Positive Class):** `0.7407` (20 of 27 returning donors correctly retrieved)
  - **Precision:** `0.4167`
  - **Accuracy:** `0.6903`
  - **Confusion Matrix:** True Negative = 58, False Positive = 28, False Negative = 7, True Positive = 20.
  - **Training Latency:** ~165 ms.

### 6. Explainability & Feature Contribution
- **Dominant Feature:** `donation_regularity` (Importance: `25.11%`). Higher loyalty rate per active tenure month is the strongest positive driver of repeat donation.
- **Secondary Features:** `recency_log` (`16.19%`), `recency_months` (`14.53%`), `recency_to_time_ratio` (`10.26%`). Shorter dormant recency strongly increases return probability.

### 7. Limitations & Bias Considerations
- Dataset originates from a specific single-center regional cohort (Taiwan); behavioral patterns may differ across demographic geographies.
- Precision of ~41.7% reflects natural donor behavior noise; balanced class weights prioritize **Recall (74.1%)** to ensure potential donors are not missed during urgent shortage drives.

---

## Model Card 2: Blood Demand Forecasting Regressor (`demand_forecast_xgboost_v1`)

### 1. Model Overview
- **Model Identifier:** `demand_forecast_xgboost_v1`
- **Model Version:** `1.0.0`
- **Model Architecture:** Gradient Boosted Trees Regressor (`n_estimators=150`, `max_depth=5`, `learning_rate=0.04`, `subsample=0.85`, `colsample_bytree=0.85`, `random_state=42`)
- **Status:** `VALIDATED` (Selected Production Candidate for Operational Demand Forecasting)
- **Artifact Path:** `models/saved/demand_forecast_xgboost_v1.joblib`

### 2. Intended Use & Scope
- **Intended Use:** Predicts daily blood unit requests across 128 individual time series (4 Blood Banks $\times$ 8 Blood Groups $\times$ 4 Components) over multi-day horizons (1, 7, 14, 30 days) for proactive stock replenishment.
- **Out-of-Scope Use:**
  - Must **NOT** be used as a standalone automated order dispatcher.
  - Must **NOT** override emergency STAT surgical requests.

### 3. Training & Evaluation Data
- **Dataset:** Chronological demand splits from `data/processed/demand_splits/`.
- **Target Feature:** `units_requested` (Continuous positive integer count).
- **Split Protocol:** Strict **Chronological Partitioning** (Zero temporal leakage).
  - Train: `2024-01-01` to `2025-06-30` (70,016 records).
  - Validation: `2025-07-01` to `2025-09-30` (11,776 records).
  - Test: `2025-10-01` to `2025-12-31` (11,776 records).

### 4. Input Features
- Categorical mappings: `bg_code`, `comp_code`, `bb_code`.
- Calendar features: `day_of_week`, `month`, `day_of_year`, `is_weekend`.
- Strictly past lag features: `lag_1`, `lag_7`, `lag_14`, `lag_28` (all historical $t-k$ values).
- Rolling statistics: `rolling_mean_7`, `rolling_mean_14`, `rolling_std_7` (computed on shifted past series).

### 5. Measured Performance Benchmarks
- **Comparison Against Baselines (Test Set):**
  - **XGBoost Regressor:** **MAE = 1.4016 units**, **RMSE = 2.3579 units**, **MAPE = 45.46%**
  - **14-day Moving Average:** MAE = 1.5091 units, RMSE = 2.4913 units, MAPE = 53.04%
  - **7-day Moving Average:** MAE = 1.5641 units, RMSE = 2.5512 units, MAPE = 57.08%
  - **Exponential Smoothing:** MAE = 1.6063 units, RMSE = 2.6237 units, MAPE = 60.03%
- **Error Reduction:** XGBoost achieves a **10.38% MAE reduction** over the 7-day Moving Average baseline.
- **Multi-Horizon Test Performance:**
  - **1-Day Horizon:** MAE = 1.1578 units (RMSE = 1.6684)
  - **7-Day Horizon:** MAE = 1.4022 units (RMSE = 2.2789)
  - **14-Day Horizon:** MAE = 1.3411 units (RMSE = 2.1979)
  - **30-Day Horizon:** MAE = 1.4034 units (RMSE = 2.3789)
- **Training Latency:** ~1,450 ms.

### 6. Safeguards & Failure Modes
- **Non-Negative Invariant:** Predictions are post-processed via non-negative clipping ($\hat{y} = \max(0, \hat{y})$).
- **Graceful Fallback:** If inference fails, the system automatically falls back to `demand_forecast_moving_average_7d` with a `MODEL_DEGRADED` telemetry alert.
