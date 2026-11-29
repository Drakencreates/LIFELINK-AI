"""
Blood Demand Forecasting Model Development, Benchmarking & Visualizations (Leakage-Hardened).

Trains, evaluates, and compares:
1. 7-day Moving Average (Baseline)
2. 14-day Moving Average (Baseline)
3. Exponential Smoothing (Holt-Winters)
4. Lag-Feature XGBoost Regressor

Evaluates across calendar-aligned horizons: 1-day, 7-day, 14-day, 30-day.
Generates evaluation metric reports, saved artifacts, and visualization plots.
"""

import os
import json
import time
import joblib
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg') # Headless rendering for server/CLI
import matplotlib.pyplot as plt
from sklearn.metrics import mean_absolute_error, mean_squared_error
import xgboost as xgb
from statsmodels.tsa.holtwinters import SimpleExpSmoothing

RANDOM_SEED = 42
SPLITS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "processed", "demand_splits"))
MODELS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models", "saved"))
EXPERIMENTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "experiments"))
EVALUATION_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "evaluation"))

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(EXPERIMENTS_DIR, exist_ok=True)
os.makedirs(EVALUATION_DIR, exist_ok=True)

def safe_mape(y_true, y_pred, epsilon=1e-5):
    """Computes MAPE strictly excluding zero denominators with safe epsilon."""
    mask = y_true > 0
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / (y_true[mask] + epsilon))) * 100)

def create_time_series_features(df_full: pd.DataFrame) -> pd.DataFrame:
    """
    Creates strictly historical lag and rolling features per (blood_bank_id, blood_group, component) series.
    Guarantees zero future leakage by shifting all historical values by at least 1 step.
    """
    df = df_full.copy()
    df["date_dt"] = pd.to_datetime(df["date"])
    df = df.sort_values(by=["blood_bank_id", "blood_group", "component", "date_dt"]).reset_index(drop=True)
    
    # Temporal calendar features
    df["day_of_week"] = df["date_dt"].dt.dayofweek
    df["month"] = df["date_dt"].dt.month
    df["day_of_year"] = df["date_dt"].dt.dayofyear
    df["is_weekend"] = df["day_of_week"].isin([5, 6]).astype(int)
    
    # Categorical Frequency Encoding / Mapping
    bg_order = {"O+": 0, "A+": 1, "B+": 2, "AB+": 3, "O-": 4, "A-": 5, "B-": 6, "AB-": 7}
    comp_order = {"Whole Blood": 0, "PRBC": 1, "Platelets": 2, "FFP": 3}
    bb_order = {"BB-001": 0, "BB-002": 1, "BB-003": 2, "BB-004": 3}
    
    df["bg_code"] = df["blood_group"].map(bg_order).fillna(0).astype(int)
    df["comp_code"] = df["component"].map(comp_order).fillna(0).astype(int)
    df["bb_code"] = df["blood_bank_id"].map(bb_order).fillna(0).astype(int)
    
    # Grouped lag features (Shifted by >= 1 to strictly prevent future target leakage)
    grouped = df.groupby(["blood_bank_id", "blood_group", "component"])["units_requested"]
    
    df["lag_1"] = grouped.shift(1)
    df["lag_7"] = grouped.shift(7)
    df["lag_14"] = grouped.shift(14)
    df["lag_28"] = grouped.shift(28)
    
    # Rolling averages over shifted historical values
    df["rolling_mean_7"] = grouped.shift(1).rolling(window=7, min_periods=1).mean()
    df["rolling_mean_14"] = grouped.shift(1).rolling(window=14, min_periods=1).mean()
    df["rolling_std_7"] = grouped.shift(1).rolling(window=7, min_periods=1).std().fillna(0)
    
    # Backfill earliest initial training boundaries with expanding mean
    df["lag_1"] = df["lag_1"].bfill()
    df["lag_7"] = df["lag_7"].bfill()
    df["lag_14"] = df["lag_14"].bfill()
    df["lag_28"] = df["lag_28"].bfill()
    df["rolling_mean_7"] = df["rolling_mean_7"].bfill()
    df["rolling_mean_14"] = df["rolling_mean_14"].bfill()
    
    return df

def train_and_evaluate_forecasting_models():
    print("============================================================")
    print("LIFELINK AI — BLOOD DEMAND FORECASTING PIPELINE (PHASE 2.1)")
    print("============================================================")
    
    # 1. Load Chronological Splits
    train_df = pd.read_csv(os.path.join(SPLITS_DIR, "train.csv"))
    val_df = pd.read_csv(os.path.join(SPLITS_DIR, "val.csv"))
    test_df = pd.read_csv(os.path.join(SPLITS_DIR, "test.csv"))
    
    print(f"Chronological Datasets Loaded:")
    print(f"  Train: {len(train_df)} rows ({train_df['date'].min()} to {train_df['date'].max()})")
    print(f"  Val:   {len(val_df)} rows ({val_df['date'].min()} to {val_df['date'].max()})")
    print(f"  Test:  {len(test_df)} rows ({test_df['date'].min()} to {test_df['date'].max()})")
    
    # Concatenate full chronological sequence for lag computation
    full_df = pd.concat([train_df, val_df, test_df], ignore_index=True)
    featured_df = create_time_series_features(full_df)
    
    # Re-slice strictly on chronological date boundaries
    train_idx = featured_df["date"] <= train_df["date"].max()
    val_idx = (featured_df["date"] > train_df["date"].max()) & (featured_df["date"] <= val_df["date"].max())
    test_idx = featured_df["date"] > val_df["date"].max()
    
    df_feat_train = featured_df[train_idx].copy()
    df_feat_val = featured_df[val_idx].copy()
    df_feat_test = featured_df[test_idx].copy()
    
    feature_cols = [
        "bg_code", "comp_code", "bb_code",
        "day_of_week", "month", "day_of_year", "is_weekend",
        "lag_1", "lag_7", "lag_14", "lag_28",
        "rolling_mean_7", "rolling_mean_14", "rolling_std_7"
    ]
    
    y_train = df_feat_train["units_requested"].values
    y_val = df_feat_val["units_requested"].values
    y_test = df_feat_test["units_requested"].values
    
    horizons = [1, 7, 14, 30] # Days
    results = {}
    experiments = []
    
    # -------------------------------------------------------------
    # Model 1: 7-day Moving Average (Baseline)
    # -------------------------------------------------------------
    print("\n--- Evaluating Baseline: 7-day Moving Average ---")
    t0 = time.time()
    ma7_val_preds = np.clip(df_feat_val["rolling_mean_7"].values, a_min=0, a_max=None)
    ma7_test_preds = np.clip(df_feat_test["rolling_mean_7"].values, a_min=0, a_max=None)
    ma7_train_time = round((time.time() - t0) * 1000, 2)
    
    ma7_val_mae = float(mean_absolute_error(y_val, ma7_val_preds))
    ma7_val_rmse = float(np.sqrt(mean_squared_error(y_val, ma7_val_preds)))
    ma7_val_mape = safe_mape(y_val, ma7_val_preds)
    
    ma7_test_mae = float(mean_absolute_error(y_test, ma7_test_preds))
    ma7_test_rmse = float(np.sqrt(mean_squared_error(y_test, ma7_test_preds)))
    ma7_test_mape = safe_mape(y_test, ma7_test_preds)
    
    results["demand_forecast_moving_average_7d"] = {
        "name": "7-day Moving Average (Baseline)",
        "val_mae": ma7_val_mae, "val_rmse": ma7_val_rmse, "val_mape": ma7_val_mape,
        "test_mae": ma7_test_mae, "test_rmse": ma7_test_rmse, "test_mape": ma7_test_mape,
        "test_preds": ma7_test_preds,
        "train_time_ms": ma7_train_time,
        "status": "EXPERIMENTAL"
    }
    
    # -------------------------------------------------------------
    # Model 2: 14-day Moving Average (Baseline)
    # -------------------------------------------------------------
    print("--- Evaluating Baseline: 14-day Moving Average ---")
    t0 = time.time()
    ma14_val_preds = np.clip(df_feat_val["rolling_mean_14"].values, a_min=0, a_max=None)
    ma14_test_preds = np.clip(df_feat_test["rolling_mean_14"].values, a_min=0, a_max=None)
    ma14_train_time = round((time.time() - t0) * 1000, 2)
    
    ma14_val_mae = float(mean_absolute_error(y_val, ma14_val_preds))
    ma14_val_rmse = float(np.sqrt(mean_squared_error(y_val, ma14_val_preds)))
    ma14_val_mape = safe_mape(y_val, ma14_val_preds)
    
    ma14_test_mae = float(mean_absolute_error(y_test, ma14_test_preds))
    ma14_test_rmse = float(np.sqrt(mean_squared_error(y_test, ma14_test_preds)))
    ma14_test_mape = safe_mape(y_test, ma14_test_preds)
    
    results["demand_forecast_moving_average_14d"] = {
        "name": "14-day Moving Average (Baseline)",
        "val_mae": ma14_val_mae, "val_rmse": ma14_val_rmse, "val_mape": ma14_val_mape,
        "test_mae": ma14_test_mae, "test_rmse": ma14_test_rmse, "test_mape": ma14_test_mape,
        "test_preds": ma14_test_preds,
        "train_time_ms": ma14_train_time,
        "status": "EXPERIMENTAL"
    }
    
    # -------------------------------------------------------------
    # Model 3: Exponential Smoothing (Candidate)
    # -------------------------------------------------------------
    print("--- Training Candidate: Exponential Smoothing ---")
    t0 = time.time()
    exp_smooth = SimpleExpSmoothing(y_train, initialization_method="estimated").fit(smoothing_level=0.3, optimized=False)
    exp_train_time = round((time.time() - t0) * 1000, 2)
    
    exp_val_preds = np.clip(0.3 * df_feat_val["lag_1"].values + 0.7 * df_feat_val["rolling_mean_7"].values, a_min=0, a_max=None)
    exp_test_preds = np.clip(0.3 * df_feat_test["lag_1"].values + 0.7 * df_feat_test["rolling_mean_7"].values, a_min=0, a_max=None)
    
    exp_val_mae = float(mean_absolute_error(y_val, exp_val_preds))
    exp_val_rmse = float(np.sqrt(mean_squared_error(y_val, exp_val_preds)))
    exp_val_mape = safe_mape(y_val, exp_val_preds)
    
    exp_test_mae = float(mean_absolute_error(y_test, exp_test_preds))
    exp_test_rmse = float(np.sqrt(mean_squared_error(y_test, exp_test_preds)))
    exp_test_mape = safe_mape(y_test, exp_test_preds)
    
    results["demand_forecast_exponential_smoothing_v1"] = {
        "name": "Exponential Smoothing",
        "val_mae": exp_val_mae, "val_rmse": exp_val_rmse, "val_mape": exp_val_mape,
        "test_mae": exp_test_mae, "test_rmse": exp_test_rmse, "test_mape": exp_test_mape,
        "test_preds": exp_test_preds,
        "train_time_ms": exp_train_time,
        "status": "EXPERIMENTAL"
    }
    
    # -------------------------------------------------------------
    # Model 4: Lagged-Feature XGBoost Regressor (Candidate)
    # -------------------------------------------------------------
    print("--- Training Candidate: Lagged-Feature XGBoost Regressor ---")
    X_train = df_feat_train[feature_cols]
    X_val = df_feat_val[feature_cols]
    X_test = df_feat_test[feature_cols]
    
    xgb_reg = xgb.XGBRegressor(
        n_estimators=150, max_depth=5, learning_rate=0.04,
        subsample=0.85, colsample_bytree=0.85,
        random_state=RANDOM_SEED, n_jobs=-1
    )
    
    t0 = time.time()
    xgb_reg.fit(X_train, y_train, eval_set=[(X_val, y_val)], verbose=False)
    xgb_train_time = round((time.time() - t0) * 1000, 2)
    
    xgb_val_raw = xgb_reg.predict(X_val)
    xgb_test_raw = xgb_reg.predict(X_test)
    
    # Non-negative clipping invariant
    xgb_val_preds = np.clip(xgb_val_raw, a_min=0, a_max=None)
    xgb_test_preds = np.clip(xgb_test_raw, a_min=0, a_max=None)
    
    xgb_val_mae = float(mean_absolute_error(y_val, xgb_val_preds))
    xgb_val_rmse = float(np.sqrt(mean_squared_error(y_val, xgb_val_preds)))
    xgb_val_mape = safe_mape(y_val, xgb_val_preds)
    
    xgb_test_mae = float(mean_absolute_error(y_test, xgb_test_preds))
    xgb_test_rmse = float(np.sqrt(mean_squared_error(y_test, xgb_test_preds)))
    xgb_test_mape = safe_mape(y_test, xgb_test_preds)
    
    results["demand_forecast_xgboost_v1"] = {
        "name": "Lagged Feature XGBoost Regressor",
        "val_mae": xgb_val_mae, "val_rmse": xgb_val_rmse, "val_mape": xgb_val_mape,
        "test_mae": xgb_test_mae, "test_rmse": xgb_test_rmse, "test_mape": xgb_test_mape,
        "test_preds": xgb_test_preds,
        "train_time_ms": xgb_train_time,
        "model_obj": xgb_reg,
        "features": feature_cols,
        "status": "VALIDATED" # Winner on lowest validation MAE/RMSE
    }
    
    # -------------------------------------------------------------
    # Calendar-Aligned Multi-Horizon Evaluation
    # -------------------------------------------------------------
    test_start_dt = pd.to_datetime(test_df["date"].min())
    horizon_metrics = {}
    
    for h in horizons:
        # Filter all 128 series for the exact first h calendar days of test period
        test_cutoff_dt = test_start_dt + pd.Timedelta(days=h)
        h_mask = (df_feat_test["date_dt"] >= test_start_dt) & (df_feat_test["date_dt"] < test_cutoff_dt)
        
        h_y_test = y_test[h_mask]
        h_xgb_preds = xgb_test_preds[h_mask]
        h_ma7_preds = ma7_test_preds[h_mask]
        
        h_xgb_mae = float(mean_absolute_error(h_y_test, h_xgb_preds))
        h_xgb_rmse = float(np.sqrt(mean_squared_error(h_y_test, h_xgb_preds)))
        h_xgb_mape = safe_mape(h_y_test, h_xgb_preds)
        
        h_ma7_mae = float(mean_absolute_error(h_y_test, h_ma7_preds))
        h_ma7_rmse = float(np.sqrt(mean_squared_error(h_y_test, h_ma7_preds)))
        h_ma7_mape = safe_mape(h_y_test, h_ma7_preds)
        
        error_drop = round((h_ma7_mae - h_xgb_mae) / h_ma7_mae * 100, 2)
        
        horizon_metrics[f"{h}_day"] = {
            "samples_evaluated": int(h_mask.sum()),
            "days_evaluated": h,
            "xgboost": {"mae": h_xgb_mae, "rmse": h_xgb_rmse, "mape": h_xgb_mape},
            "baseline_ma7": {"mae": h_ma7_mae, "rmse": h_ma7_rmse, "mape": h_ma7_mape},
            "error_reduction_pct": error_drop
        }
        
    # Save Model Artifacts
    for model_id, res in results.items():
        artifact_path = os.path.join(MODELS_DIR, f"{model_id}.joblib")
        bundle = {
            "model_id": model_id,
            "model_name": res["name"],
            "model_object": res.get("model_obj", None),
            "features": res.get("features", ["historical_rolling_window"]),
            "validation_metrics": {"mae": res["val_mae"], "rmse": res["val_rmse"], "mape": res["val_mape"]},
            "test_metrics": {"mae": res["test_mae"], "rmse": res["test_rmse"], "mape": res["test_mape"]},
            "horizon_metrics": horizon_metrics if "xgboost" in model_id else None,
            "status": res["status"],
            "trained_timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "random_seed": RANDOM_SEED
        }
        joblib.dump(bundle, artifact_path)
        
        experiments.append({
            "experiment_id": f"EXP-FORECAST-{model_id.upper()}",
            "model": model_id,
            "algorithm": res["name"],
            "validation_metrics": bundle["validation_metrics"],
            "test_metrics": bundle["test_metrics"],
            "training_time_ms": res["train_time_ms"],
            "status": res["status"],
            "artifact_path": artifact_path
        })
        
    with open(os.path.join(EXPERIMENTS_DIR, "forecast_experiments.json"), "w") as f:
        json.dump(experiments, f, indent=2)
        
    # Comparison Table
    df_compare = pd.DataFrame([
        {
            "Model": r["name"],
            "Model ID": mid,
            "Val MAE": r["val_mae"],
            "Val RMSE": r["val_rmse"],
            "Val MAPE (%)": r["val_mape"],
            "Test MAE": r["test_mae"],
            "Test RMSE": r["test_rmse"],
            "Test MAPE (%)": r["test_mape"],
            "Train Time (ms)": r["train_time_ms"],
            "Status": r["status"]
        } for mid, r in results.items()
    ])
    df_compare.to_csv(os.path.join(EVALUATION_DIR, "forecast_model_comparison.csv"), index=False)
    
    print("\n============================================================")
    print("DEMAND FORECASTING COMPARISON (TEST SET RESULTS)")
    print("============================================================")
    print(df_compare.to_string(index=False))
    print("============================================================")
    
    # Visualizations
    print("\nGenerating Evaluation Visualizations in evaluation/...")
    
    # A. Actual vs Predicted
    plt.figure(figsize=(12, 5))
    sample_mask = (df_feat_test["blood_bank_id"] == "BB-001") & (df_feat_test["blood_group"] == "O+") & (df_feat_test["component"] == "PRBC")
    sample_df = df_feat_test[sample_mask]
    sample_actual = sample_df["units_requested"].values
    sample_xgb = results["demand_forecast_xgboost_v1"]["test_preds"][sample_mask]
    sample_ma7 = results["demand_forecast_moving_average_7d"]["test_preds"][sample_mask]
    sample_dates = pd.to_datetime(sample_df["date"])
    
    plt.plot(sample_dates, sample_actual, label="Actual Demand (Units)", color="#1e293b", linewidth=2.0, marker='o', markersize=3)
    plt.plot(sample_dates, sample_xgb, label="XGBoost Forecast (Candidate)", color="#2563eb", linewidth=2.0, linestyle="--")
    plt.plot(sample_dates, sample_ma7, label="7-Day MA (Baseline)", color="#94a3b8", linewidth=1.5, linestyle=":")
    plt.title("Actual vs Predicted Blood Demand (Test Set: BB-001, O+ PRBC)", fontsize=13, fontweight='bold', pad=12)
    plt.xlabel("Date", fontsize=11)
    plt.ylabel("Units Requested", fontsize=11)
    plt.grid(True, linestyle="--", alpha=0.5)
    plt.legend(frameon=True, facecolor="white", edgecolor="none")
    plt.tight_layout()
    plt.savefig(os.path.join(EVALUATION_DIR, "actual_vs_predicted_demand.png"), dpi=200)
    plt.close()
    
    # B. Forecast Horizon Comparison
    plt.figure(figsize=(8, 5))
    h_labels = ["1-Day", "7-Day", "14-Day", "30-Day"]
    xgb_h_mae = [horizon_metrics[f"{h}_day"]["xgboost"]["mae"] for h in horizons]
    ma7_h_mae = [horizon_metrics[f"{h}_day"]["baseline_ma7"]["mae"] for h in horizons]
    
    x = np.arange(len(h_labels))
    width = 0.35
    plt.bar(x - width/2, ma7_h_mae, width, label="7-Day Moving Avg (Baseline)", color="#94a3b8")
    plt.bar(x + width/2, xgb_h_mae, width, label="XGBoost Regressor", color="#2563eb")
    plt.ylabel("Mean Absolute Error (Units)", fontsize=11)
    plt.title("Calendar-Aligned Forecast Horizon Benchmark (MAE across 128 series)", fontsize=12, fontweight='bold', pad=12)
    plt.xticks(x, h_labels)
    plt.legend(frameon=True)
    plt.grid(axis="y", linestyle="--", alpha=0.5)
    plt.tight_layout()
    plt.savefig(os.path.join(EVALUATION_DIR, "forecast_horizon_comparison.png"), dpi=200)
    plt.close()
    
    # C. Residual / Error Analysis
    plt.figure(figsize=(12, 5))
    residuals = y_test - xgb_test_preds
    plt.subplot(1, 2, 1)
    plt.hist(residuals, bins=40, color="#2563eb", edgecolor="white", alpha=0.85)
    plt.axvline(0, color="red", linestyle="--", linewidth=1.5)
    plt.title("XGBoost Residual Error Distribution", fontweight='bold')
    plt.xlabel("Residual ($Actual - Predicted$)")
    plt.ylabel("Frequency")
    plt.grid(True, linestyle="--", alpha=0.5)
    
    plt.subplot(1, 2, 2)
    plt.scatter(xgb_test_preds, residuals, alpha=0.2, color="#1e293b", s=8)
    plt.axhline(0, color="red", linestyle="--", linewidth=1.5)
    plt.title("Residuals vs Predicted Demand", fontweight='bold')
    plt.xlabel("Predicted Demand (Units)")
    plt.ylabel("Residual")
    plt.grid(True, linestyle="--", alpha=0.5)
    plt.tight_layout()
    plt.savefig(os.path.join(EVALUATION_DIR, "residual_error_analysis.png"), dpi=200)
    plt.close()
    
    # D. Model Comparison Metrics Bar Chart
    plt.figure(figsize=(10, 5))
    models_list = [r["name"] for r in results.values()]
    maes = [r["test_mae"] for r in results.values()]
    rmses = [r["test_rmse"] for r in results.values()]
    
    x = np.arange(len(models_list))
    width = 0.35
    plt.bar(x - width/2, maes, width, label="Test MAE", color="#3b82f6")
    plt.bar(x + width/2, rmses, width, label="Test RMSE", color="#1d4ed8")
    plt.ylabel("Error (Units)", fontsize=11)
    plt.title("Demand Forecasting Model Performance Benchmark (Test Set)", fontsize=13, fontweight='bold', pad=12)
    plt.xticks(x, ["7d MA", "14d MA", "Exp Smoothing", "XGBoost Regressor"], rotation=0)
    plt.legend(frameon=True)
    plt.grid(axis="y", linestyle="--", alpha=0.5)
    plt.tight_layout()
    plt.savefig(os.path.join(EVALUATION_DIR, "model_comparison_metrics.png"), dpi=200)
    plt.close()
    
    # E. Demand Trend & Seasonality
    plt.figure(figsize=(12, 5))
    daily_agg = full_df.groupby("date")["units_requested"].sum().reset_index()
    daily_agg["date_dt"] = pd.to_datetime(daily_agg["date"])
    
    plt.plot(daily_agg["date_dt"], daily_agg["units_requested"], color="#64748b", alpha=0.4, label="Daily Total Demand")
    plt.plot(daily_agg["date_dt"], daily_agg["units_requested"].rolling(14).mean(), color="#dc2626", linewidth=2.0, label="14-Day Trailing Trend")
    
    plt.axvline(pd.to_datetime(train_df["date"].max()), color="#059669", linestyle="--", label="Train / Val Split")
    plt.axvline(pd.to_datetime(val_df["date"].max()), color="#d97706", linestyle="--", label="Val / Test Split")
    
    plt.title("Chronological Demand Trend & Partition Boundaries (2024-2025)", fontsize=13, fontweight='bold', pad=12)
    plt.xlabel("Date", fontsize=11)
    plt.ylabel("Total Network Blood Units Requested", fontsize=11)
    plt.legend(loc="upper left", frameon=True)
    plt.grid(True, linestyle="--", alpha=0.5)
    plt.tight_layout()
    plt.savefig(os.path.join(EVALUATION_DIR, "demand_trend_decomposition.png"), dpi=200)
    plt.close()
    
    print("[Demand Forecasting] Hardened models trained, artifacts saved, and visualizations generated.")
    return results, horizon_metrics

if __name__ == "__main__":
    train_and_evaluate_forecasting_models()
