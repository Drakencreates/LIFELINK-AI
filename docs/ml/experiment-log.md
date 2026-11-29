# LIFELINK AI — MACHINE LEARNING EXPERIMENT LOG

> **Phase:** Phase 2 Model Development & Benchmarking  
> **Tracker Files:** `experiments/donor_experiments.json`, `experiments/forecast_experiments.json`

---

## Experiment Index

| Experiment ID | Domain | Model Identifier | Algorithm | Status | Primary Selection Metric | Result / Decision |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `EXP-DONOR-DONOR_RETURN_LOGISTIC_V1` | Donor Return | `donor_return_logistic_v1` | Logistic Regression (Baseline) | REJECTED | Val AUC: 0.7345, Val F1: 0.5067 | Baseline benchmark established. Underperformed tree models on non-linear feature interactions. |
| `EXP-DONOR-DONOR_RETURN_RANDOM_FOREST_V1` | Donor Return | `donor_return_random_forest_v1` | Random Forest Classifier | **VALIDATED** | Val AUC: **0.7405**, Val F1: **0.5000**, Test Recall: **0.7407** | Selected as Production Candidate. Highest validation AUC and balanced recall without overfitting. |
| `EXP-DONOR-DONOR_RETURN_XGBOOST_V1` | Donor Return | `donor_return_xgboost_v1` | XGBoost Classifier | REJECTED | Val AUC: 0.7263, Val F1: 0.4857, Test Recall: 0.6667 | Slight overfitting on small sample size ($N=748$), lower generalization recall. |
| `EXP-FORECAST-DEMAND_FORECAST_MOVING_AVERAGE_7D` | Demand Forecast | `demand_forecast_moving_average_7d` | 7-day Moving Average (Baseline) | EXPERIMENTAL | Val MAE: 1.6438, Test MAE: 1.5641 | Primary operational baseline established. |
| `EXP-FORECAST-DEMAND_FORECAST_MOVING_AVERAGE_14D` | Demand Forecast | `demand_forecast_moving_average_14d` | 14-day Moving Average (Baseline) | EXPERIMENTAL | Val MAE: 1.5779, Test MAE: 1.5091 | Secondary operational baseline established. |
| `EXP-FORECAST-DEMAND_FORECAST_EXPONENTIAL_SMOOTHING_V1`| Demand Forecast | `demand_forecast_exponential_smoothing_v1`| Exponential Smoothing | EXPERIMENTAL | Val MAE: 1.6872, Test MAE: 1.6063 | High sensitivity to day-of-week noise; underperformed moving averages. |
| `EXP-FORECAST-DEMAND_FORECAST_XGBOOST_V1` | Demand Forecast | `demand_forecast_xgboost_v1` | Lagged-Feature XGBoost Regressor | **VALIDATED** | Val MAE: **1.4643**, Test MAE: **1.4016** (10.38% error drop) | Selected as Production Candidate. Dominates all metrics across 1d, 7d, 14d, 30d horizons. |
