# Blood Demand Forecasting — Deep Dive Technical Report

> **Author:** LIFELINK AI ML Engineering  
> **Status:** Phase 2 Complete  
> **Target Task:** Multi-series, multi-horizon daily blood unit demand forecasting.

---

## 1. Time-Series Partitioning & Granularity

- **Dataset Source:** Chronologically partitioned operational demand series from `data/processed/demand_splits/`.
- **Target Variable:** `units_requested` (Daily count per blood bank, blood group, component).
- **Time Horizons:** Daily increments from 2024-01-01 to 2025-12-31 (731 continuous calendar days).
- **Partitions:**
  - **Train:** 2024-01-01 to 2025-06-30 (70,016 rows, 547 days)
  - **Validation:** 2025-07-01 to 2025-09-30 (11,776 rows, 92 days)
  - **Test:** 2025-10-01 to 2025-12-31 (11,776 rows, 92 days)
- **Zero-Leakage Invariant:** Lags and rolling features are shifted by $\ge 1$ time step. Future data is strictly prohibited from feature engineering.

---

## 2. Benchmark Comparison (Validation & Test Sets)

| Model | Identifier | Val MAE | Val RMSE | Val MAPE (%) | Test MAE | Test RMSE | Test MAPE (%) | Training Time | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **7-Day Moving Average (Baseline)** | `demand_forecast_moving_average_7d` | 1.6438 | 2.6647 | 55.34% | 1.5641 | 2.5512 | 57.09% | 0.0 ms | EXPERIMENTAL |
| **14-Day Moving Average (Baseline)** | `demand_forecast_moving_average_14d` | 1.5779 | 2.5920 | 50.42% | 1.5091 | 2.4913 | 53.04% | 0.0 ms | EXPERIMENTAL |
| **Exponential Smoothing** | `demand_forecast_exponential_smoothing_v1`| 1.6872 | 2.7370 | 58.27% | 1.6063 | 2.6237 | 60.03% | ~50 ms | EXPERIMENTAL |
| **Lag-Feature XGBoost Regressor** | `demand_forecast_xgboost_v1` | **1.4643** | **2.4390** | **43.53%** | **1.4016** | **2.3579** | **45.46%** | ~1450 ms | **VALIDATED** |

---

## 3. Horizon-Specific Evaluation (Test Set, XGBoost vs Baseline)

| Horizon Window | XGBoost MAE (Units) | XGBoost RMSE | 7-Day MA Baseline MAE | 7-Day MA Baseline RMSE | Error Reduction (%) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1-Day Horizon** | **1.1578** | **1.6684** | 1.4141 | 2.1158 | **18.12%** |
| **7-Day Horizon** | **1.4022** | **2.2789** | 1.5201 | 2.4645 | **7.76%** |
| **14-Day Horizon** | **1.3411** | **2.1979** | 1.5033 | 2.4410 | **10.79%** |
| **30-Day Horizon** | **1.4034** | **2.3789** | 1.5678 | 2.5714 | **10.49%** |

---

## 4. Visualizations & Analytical Artifacts

The following high-resolution evaluation figures were generated in `evaluation/`:

1. **`actual_vs_predicted_demand.png`**:
   - Compares ground truth test demand against XGBoost predictions and 7-day Moving Average for high-volume units (BB-001, O+ PRBC). Shows XGBoost accurately capturing elective surgery day-of-week peaks and sudden demand surges.
2. **`forecast_horizon_comparison.png`**:
   - Bar chart illustrating error across 1-day, 7-day, 14-day, and 30-day forecast horizons.
3. **`residual_error_analysis.png`**:
   - Residual distribution ($Actual - Predicted$) centered tightly around zero with symmetric variance and homoscedastic dispersion across demand magnitude.
4. **`model_comparison_metrics.png`**:
   - Direct visual benchmark of test MAE and RMSE across all 4 candidate models.
5. **`demand_trend_decomposition.png`**:
   - Full 2-year demand curve illustrating annual trends, seasonal platelet surges, and train/val/test chronological partition boundaries.

---

## 5. Selection Rationale & Safeguards

- **Candidate Selection:** `demand_forecast_xgboost_v1` is selected as the production model as it consistently achieves the lowest MAE (1.4016 units) and RMSE (2.3579 units) across both validation and test sets.
- **Non-Negative Post-Processing:** All predictions pass through a non-negative constraint layer ($\hat{y} \ge 0$).
- **Fallback Policy:** If the XGBoost service is unreachable or encounters invalid input features, the system seamlessly degrades to the 7-day Moving Average calculation.
