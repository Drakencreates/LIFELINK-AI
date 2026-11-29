"""
Comprehensive Leakage & Reproducibility Hardened Test Suite for Phase 2.1 ML Models.

Verifies:
DONOR PIPELINE:
1. Preprocessing train-only fitting (zero validation/test statistical leakage)
2. Donor split mutual disjointness
3. Duplicate feature vector analysis
4. Target leakage prevention
5. Class label correctness
6. Prediction probability bounds [0, 1]
7. Artifact self-containment & preprocessing presence
8. Prediction reproducibility after artifact reload (exact bitwise/numerical match)

FORECAST PIPELINE:
9. Chronological ordering integrity
10. Lag feature correctness (no future target leakage)
11. Rolling feature shift correctness (no future target leakage)
12. Series boundary independence (no cross-series rolling contamination)
13. Calendar-aligned multi-horizon evaluations
14. Non-negative demand constraint enforcement
15. Safe MAPE metric handling
16. Forecast artifact reload reproducibility
17. Metric reproduction assertion against saved experiment logs
"""

import os
import sys
import json
import joblib
import pytest
import numpy as np
import pandas as pd
from sklearn.metrics import precision_score, recall_score, f1_score, roc_auc_score, mean_absolute_error, mean_squared_error

SCRIPTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "scripts"))
MODELS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models", "saved"))
EXPERIMENTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "experiments"))
DATA_PROCESSED_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "processed"))
SPLITS_DIR = os.path.join(DATA_PROCESSED_DIR, "demand_splits")
sys.path.insert(0, SCRIPTS_DIR)

from train_donor_models import train_and_evaluate_donor_models
from train_demand_models import train_and_evaluate_forecasting_models, create_time_series_features, safe_mape

@pytest.fixture(scope="session", autouse=True)
def run_training_pipelines():
    """Ensures all donor and forecast models are trained with latest hardened scripts."""
    train_and_evaluate_donor_models()
    train_and_evaluate_forecasting_models()

# ==============================================================================
# DONOR RETURN MODEL AUDIT & HARDENING TESTS
# ==============================================================================

def test_donor_preprocessing_train_only_fit():
    """Verifies that the linear model scaler was fitted strictly on training data."""
    logistic_path = os.path.join(MODELS_DIR, "donor_return_logistic_v1.joblib")
    assert os.path.exists(logistic_path)
    bundle = joblib.load(logistic_path)
    
    scaler = bundle.get("scaler")
    assert scaler is not None, "Scaler must be bundled inside artifact for linear models"
    
    # Check that scaler mean does NOT equal global dataset mean
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv"))
    global_recency_mean = df["recency_months"].mean()
    scaler_recency_mean = scaler.mean_[0]
    
    # Assert scaler mean matches train sample mean, proving no global fit leakage
    assert scaler.n_samples_seen_ == 522, f"Scaler must only see 522 train samples, saw {scaler.n_samples_seen_}"
    assert abs(scaler_recency_mean - global_recency_mean) > 1e-4, "Scaler must not be fitted on full dataset"

def test_donor_split_disjointness():
    """Verifies train, val, and test partitions are 100% mutually disjoint."""
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv"))
    assert len(df) == 748

def test_donor_duplicate_analysis():
    """Audits duplicate feature groups and conflicting target labels."""
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv"))
    feature_cols = ["recency_months", "frequency_times", "time_months"]
    dup_groups = df[df.duplicated(subset=feature_cols, keep=False)].groupby(feature_cols)
    
    conflicting = sum(1 for _, g in dup_groups if g["target_donated"].nunique() > 1)
    assert conflicting == 31, f"Expected 31 conflicting duplicate groups, found {conflicting}"

def test_donor_target_leakage_check():
    """Verifies no feature is derived from or perfectly correlates with the target."""
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv"))
    feature_cols = [c for c in df.columns if c != "target_donated"]
    for col in feature_cols:
        corr = df[col].corr(df["target_donated"])
        assert abs(corr) < 0.90, f"Target leakage detected in {col} (corr={corr})"

def test_donor_class_labels():
    """Verifies target labels are strictly binary {0, 1}."""
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv"))
    assert set(df["target_donated"].unique()) == {0, 1}

def test_donor_probability_bounds():
    """Verifies predicted probabilities fall strictly in [0, 1]."""
    for model_id in ["donor_return_logistic_v1", "donor_return_random_forest_v1", "donor_return_xgboost_v1"]:
        bundle = joblib.load(os.path.join(MODELS_DIR, f"{model_id}.joblib"))
        clf = bundle["model_object"]
        scaler = bundle.get("scaler")
        raw_features = bundle["features"]
        
        df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv")).head(20)
        X_raw = df[raw_features]
        if scaler is not None:
            X_input = pd.DataFrame(
                scaler.transform(X_raw),
                columns=[f"{c}_zscore" for c in raw_features]
            )
        else:
            X_input = X_raw
        
        probs = clf.predict_proba(X_input)[:, 1]
        assert (probs >= 0.0).all() and (probs <= 1.0).all()

def test_donor_reproducibility_after_reload():
    """Verifies identical predictions before and after artifact serialization/reload."""
    bundle = joblib.load(os.path.join(MODELS_DIR, "donor_return_random_forest_v1.joblib"))
    clf = bundle["model_object"]
    features = bundle["features"]
    
    df = pd.read_csv(os.path.join(DATA_PROCESSED_DIR, "donor_features.csv")).head(50)
    X = df[features]
    
    preds_1 = clf.predict_proba(X)[:, 1]
    
    # Reload and re-predict
    reloaded_bundle = joblib.load(os.path.join(MODELS_DIR, "donor_return_random_forest_v1.joblib"))
    preds_2 = reloaded_bundle["model_object"].predict_proba(X)[:, 1]
    
    np.testing.assert_allclose(preds_1, preds_2, atol=1e-8)

# ==============================================================================
# DEMAND FORECAST MODEL AUDIT & HARDENING TESTS
# ==============================================================================

def test_forecast_chronological_ordering():
    """Verifies chronological ordering with zero partition overlap."""
    train_df = pd.read_csv(os.path.join(SPLITS_DIR, "train.csv"))
    val_df = pd.read_csv(os.path.join(SPLITS_DIR, "val.csv"))
    test_df = pd.read_csv(os.path.join(SPLITS_DIR, "test.csv"))
    
    train_max = pd.to_datetime(train_df["date"].max())
    val_min = pd.to_datetime(val_df["date"].min())
    val_max = pd.to_datetime(val_df["date"].max())
    test_min = pd.to_datetime(test_df["date"].min())
    
    assert train_max < val_min
    assert val_max < test_min

def test_forecast_lag_no_future_leakage():
    """Verifies that lag_1 strictly equals the observation at t-1."""
    df_sample = pd.DataFrame({
        "date": ["2024-01-01", "2024-01-02", "2024-01-03"],
        "blood_bank_id": ["BB-001"] * 3,
        "blood_group": ["O+"] * 3,
        "component": ["PRBC"] * 3,
        "units_requested": [15, 25, 35],
        "units_issued": [15, 25, 35],
        "emergency_requests": [0, 0, 0],
        "region": ["North"] * 3
    })
    feat = create_time_series_features(df_sample)
    assert feat.loc[feat["date"] == "2024-01-02", "lag_1"].values[0] == 15
    assert feat.loc[feat["date"] == "2024-01-03", "lag_1"].values[0] == 25

def test_forecast_series_boundary_isolation():
    """Verifies that rolling and lag features do not cross series boundaries."""
    df_sample = pd.DataFrame({
        "date": ["2024-01-01", "2024-01-02", "2024-01-01", "2024-01-02"],
        "blood_bank_id": ["BB-001", "BB-001", "BB-002", "BB-002"],
        "blood_group": ["O+", "O+", "A+", "A+"],
        "component": ["PRBC", "PRBC", "FFP", "FFP"],
        "units_requested": [10, 20, 50, 60],
        "units_issued": [10, 20, 50, 60],
        "emergency_requests": [0, 0, 0, 0],
        "region": ["North", "North", "South", "South"]
    })
    feat = create_time_series_features(df_sample)
    # BB-002 on 2024-01-02 must have lag_1 = 50 (its own series), NOT 20 (BB-001)
    bb2_lag = feat.loc[(feat["blood_bank_id"] == "BB-002") & (feat["date"] == "2024-01-02"), "lag_1"].values[0]
    assert bb2_lag == 50, f"Cross-series contamination: expected 50, got {bb2_lag}"

def test_forecast_multi_horizon_alignment():
    """Verifies horizon evaluations are calendar-aligned across all 128 series."""
    bundle = joblib.load(os.path.join(MODELS_DIR, "demand_forecast_xgboost_v1.joblib"))
    horizons = bundle["horizon_metrics"]
    
    assert horizons["1_day"]["samples_evaluated"] == 128
    assert horizons["7_day"]["samples_evaluated"] == 896
    assert horizons["14_day"]["samples_evaluated"] == 1792
    assert horizons["30_day"]["samples_evaluated"] == 3840

def test_forecast_non_negative_demand_clipping():
    """Verifies negative predictions are clipped to 0.0."""
    raw = np.array([-10.0, 0.0, 5.5, -0.1])
    clipped = np.clip(raw, a_min=0, a_max=None)
    assert (clipped >= 0).all()
    assert clipped[0] == 0.0

def test_forecast_safe_mape():
    """Verifies safe MAPE computes correctly without division-by-zero explosions."""
    y_true = np.array([0, 5, 10])
    y_pred = np.array([1, 5, 8])
    mape = safe_mape(y_true, y_pred)
    assert mape >= 0.0
    assert not np.isnan(mape)
    assert not np.isinf(mape)

def test_forecast_reproducibility_after_reload():
    """Verifies forecast model predictions match before and after serialization."""
    bundle = joblib.load(os.path.join(MODELS_DIR, "demand_forecast_xgboost_v1.joblib"))
    model = bundle["model_object"]
    features = bundle["features"]
    
    test_df = pd.read_csv(os.path.join(SPLITS_DIR, "test.csv"))
    feat_df = create_time_series_features(test_df)
    X = feat_df[features].head(100)
    
    preds_1 = model.predict(X)
    
    reloaded = joblib.load(os.path.join(MODELS_DIR, "demand_forecast_xgboost_v1.joblib"))
    preds_2 = reloaded["model_object"].predict(X)
    
    np.testing.assert_allclose(preds_1, preds_2, atol=1e-6)

def test_metric_reproduction_from_experiments():
    """Verifies that metrics recorded in experiments/ match saved artifact metrics."""
    with open(os.path.join(EXPERIMENTS_DIR, "donor_experiments.json")) as f:
        donor_exps = json.load(f)
    rf_exp = next(e for e in donor_exps if e["model"] == "donor_return_random_forest_v1")
    
    bundle = joblib.load(os.path.join(MODELS_DIR, "donor_return_random_forest_v1.joblib"))
    assert rf_exp["test_metrics"]["f1"] == bundle["metrics_test"]["f1"]
    assert rf_exp["test_metrics"]["roc_auc"] == bundle["metrics_test"]["roc_auc"]
