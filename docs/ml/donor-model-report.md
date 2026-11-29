# Donor Return Propensity Prediction — Deep Dive Technical Report

> **Author:** LIFELINK AI ML Engineering  
> **Status:** Phase 2 Complete  
> **Target Task:** Binary classification predicting if a historical donor will return/donate in target window.

---

## 1. Dataset & Class Imbalance Analysis

The processed UCI Blood Transfusion Service Center Dataset (`data/processed/donor_features.csv`) contains **748 total instances**:
- **Class 0 (Did Not Donate):** 570 records ($76.20\%$)
- **Class 1 (Donated):** 178 records ($23.80\%$)
- **Imbalance Ratio:** ~3.20 : 1

### Partitioning Strategy
A **Stratified 70 / 15 / 15 Train-Validation-Test Split** (`random_state=42`) was executed:
- **Training Set:** 522 samples (124 Positive / 23.75%)
- **Validation Set:** 113 samples (27 Positive / 23.89%)
- **Test Set:** 113 samples (27 Positive / 23.89%)

Stratification guarantees uniform positive class prevalence across partitions while preventing any leakage from validation/test distributions into training.

---

## 2. Model Benchmarks & Comparison

All models were tuned on the **Validation Set** and independently benchmarked on the isolated **Test Set**:

| Model Architecture | Identifier | Val F1 | Val AUC | Test Precision | Test Recall | Test F1 | Test ROC-AUC | Test Accuracy | Training Time | Validation Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Logistic Regression (Baseline)** | `donor_return_logistic_v1` | 0.5067 | 0.7345 | **0.4255** | **0.7407** | **0.5405** | **0.7606** | **0.6991** | ~15 ms | REJECTED |
| **Random Forest Classifier** | `donor_return_random_forest_v1` | **0.5000** | **0.7405** | 0.4167 | **0.7407** | 0.5333 | 0.7450 | 0.6903 | ~230 ms | **VALIDATED** |
| **XGBoost Classifier** | `donor_return_xgboost_v1` | 0.4857 | 0.7263 | 0.3673 | 0.6667 | 0.4737 | 0.7061 | 0.6460 | ~220 ms | REJECTED |

---

## 3. Selection Rationale

### Selection Criterion:
In a healthcare blood donor mobilization system, **Recall on the positive class** and **Validation ROC-AUC calibration** are prioritized over raw accuracy:
- Missing an eligible, willing donor during an acute shortage has high operational cost.
- Overly complex models (XGBoost) showed signs of slight overfitting on this relatively small dataset ($N=748$), resulting in lower test recall ($66.7\%$) and test AUC ($0.7061$).
- **Random Forest Classifier (`donor_return_random_forest_v1`)** achieved the highest **Validation ROC-AUC (0.7405)**, robust test recall (**74.07%** / 20 of 27 positive donors correctly identified), and stable non-linear feature interaction modeling without the strict linearity assumptions of Logistic Regression.

---

## 4. Model Explainability & Feature Contribution

### Random Forest Feature Importance (MDI):
1. **`donation_regularity` ($Frequency / (Time + 1)$):** **25.11%** — Strongest predictor. Donors with frequent donations per month of tenure are significantly more likely to return.
2. **`recency_log` & `recency_months`:** **30.72% (combined)** — Negative correlation with donation dormancy. Recent donors have high response rates.
3. **`recency_to_time_ratio`:** **10.26%** — Relative dormancy proportion.
4. **`frequency_times`:** **9.24%** — Total lifetime volume anchor.
5. **`time_months`:** **8.55%** — Overall donor tenure duration.

### Logistic Regression Coefficients:
- `recency_to_time_ratio`: **-1.1607** (Lapsed dormancy strongly reduces return odds)
- `time_months_zscore`: **-0.7825** (Longer inactive tenure reduces return odds)
- `frequency_times_zscore`: **+0.7061** (Higher donation count increases return odds)
- `donation_regularity`: **+0.6656** (Higher regularity increases return odds)
- `recency_months_zscore`: **-0.5030** (Higher recency months reduces return odds)

---

## 5. Confusion Matrix Analysis (Test Set, N=113)

```
                     Predicted Negative    Predicted Positive
Actual Negative (0)         58                     28
Actual Positive (1)          7                     20
```
- **True Negative Rate (Specificity):** $58 / 86 = 67.44\%$
- **True Positive Rate (Sensitivity / Recall):** $20 / 27 = 74.07\%$
- **False Negative Rate:** $7 / 27 = 25.93\%$
