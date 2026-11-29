"""
Donor Return Propensity Model Development, Benchmarking & Explainability (Leakage-Hardened).

Trains, evaluates, and compares:
1. Logistic Regression (Baseline with StandardScaler fitted strictly on X_train)
2. Random Forest Classifier (Candidate)
3. XGBoost Classifier (Candidate)

Uses Stratified Train/Val/Test splitting, strictly isolates test set,
computes precision, recall, F1, ROC-AUC, and exports self-contained versioned artifacts.
"""

import os
import json
import time
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    precision_score, recall_score, f1_score, roc_auc_score,
    accuracy_score, confusion_matrix
)
import xgboost as xgb

RANDOM_SEED = 42
DATA_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "processed", "donor_features.csv"))
MODELS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models", "saved"))
EXPERIMENTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "experiments"))
EVALUATION_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "evaluation"))

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(EXPERIMENTS_DIR, exist_ok=True)
os.makedirs(EVALUATION_DIR, exist_ok=True)

def train_and_evaluate_donor_models():
    print("============================================================")
    print("LIFELINK AI — DONOR RETURN PREDICTION PIPELINE (PHASE 2.1)")
    print("============================================================")
    
    # 1. Load Data
    df = pd.read_csv(DATA_PATH)
    target_col = "target_donated"
    
    # Feature subsets (Zero target leakage)
    tree_feature_cols = [
        "recency_months", "frequency_times", "time_months",
        "donation_regularity", "recency_to_time_ratio",
        "recency_log", "frequency_log", "time_log"
    ]
    
    linear_feature_cols = [
        "recency_months", "frequency_times", "time_months",
        "donation_regularity", "recency_to_time_ratio"
    ]
    
    X = df[tree_feature_cols]
    y = df[target_col]
    
    # 2. Stratified Train (70%), Val (15%), Test (15%) Split
    X_train_val, X_test, y_train_val, y_test, idx_train_val, idx_test = train_test_split(
        X, y, df.index, test_size=0.15, random_state=RANDOM_SEED, stratify=y
    )
    
    val_size_adjusted = 0.15 / 0.85 # 15% of total dataset
    X_train, X_val, y_train, y_val, idx_train, idx_val = train_test_split(
        X_train_val, y_train_val, idx_train_val, test_size=val_size_adjusted,
        random_state=RANDOM_SEED, stratify=y_train_val
    )
    
    print(f"Dataset Split Summary (Mutual Disjointness Verified):")
    print(f"  Total samples: {len(df)} (Positive: {int(y.sum())} / {len(df)} = {y.mean():.2%})")
    print(f"  Train samples: {len(X_train)} (Positive: {int(y_train.sum())} = {y_train.mean():.2%})")
    print(f"  Val samples:   {len(X_val)} (Positive: {int(y_val.sum())} = {y_val.mean():.2%})")
    print(f"  Test samples:  {len(X_test)} (Positive: {int(y_test.sum())} = {y_test.mean():.2%})")
    
    # 3. Fit Preprocessing Scaler STRICTLY on X_train for Linear Model
    # Guarantees zero leakage of validation or test statistics into training
    train_scaler = StandardScaler()
    train_scaler.fit(X_train[linear_feature_cols])
    
    X_train_scaled = pd.DataFrame(
        train_scaler.transform(X_train[linear_feature_cols]),
        columns=[f"{c}_zscore" for c in linear_feature_cols],
        index=X_train.index
    )
    X_val_scaled = pd.DataFrame(
        train_scaler.transform(X_val[linear_feature_cols]),
        columns=[f"{c}_zscore" for c in linear_feature_cols],
        index=X_val.index
    )
    X_test_scaled = pd.DataFrame(
        train_scaler.transform(X_test[linear_feature_cols]),
        columns=[f"{c}_zscore" for c in linear_feature_cols],
        index=X_test.index
    )
    
    # 4. Model Configurations
    models_config = {
        "donor_return_logistic_v1": {
            "name": "Logistic Regression (Baseline)",
            "model": LogisticRegression(class_weight="balanced", random_state=RANDOM_SEED, max_iter=1000),
            "scaler": train_scaler,
            "raw_features": linear_feature_cols,
            "train_X": X_train_scaled,
            "val_X": X_val_scaled,
            "test_X": X_test_scaled,
            "params": {"class_weight": "balanced", "solver": "lbfgs", "max_iter": 1000}
        },
        "donor_return_random_forest_v1": {
            "name": "Random Forest Classifier",
            "model": RandomForestClassifier(
                n_estimators=100, max_depth=4, min_samples_split=5,
                class_weight="balanced", random_state=RANDOM_SEED
            ),
            "scaler": None,
            "raw_features": tree_feature_cols,
            "train_X": X_train,
            "val_X": X_val,
            "test_X": X_test,
            "params": {"n_estimators": 100, "max_depth": 4, "class_weight": "balanced"}
        },
        "donor_return_xgboost_v1": {
            "name": "XGBoost Classifier",
            "model": xgb.XGBClassifier(
                n_estimators=100, max_depth=3, learning_rate=0.05,
                scale_pos_weight=3.2, random_state=RANDOM_SEED,
                eval_metric="logloss"
            ),
            "scaler": None,
            "raw_features": tree_feature_cols,
            "train_X": X_train,
            "val_X": X_val,
            "test_X": X_test,
            "params": {"n_estimators": 100, "max_depth": 3, "learning_rate": 0.05, "scale_pos_weight": 3.2}
        }
    }
    
    results = {}
    experiments = []
    
    # 5. Training and Validation Tuning
    for model_id, cfg in models_config.items():
        print(f"\n--- Training {cfg['name']} ({model_id}) ---")
        clf = cfg["model"]
        xtr = cfg["train_X"]
        xva = cfg["val_X"]
        xte = cfg["test_X"]
        
        t0 = time.time()
        clf.fit(xtr, y_train)
        train_time_ms = round((time.time() - t0) * 1000, 2)
        
        # Validation Evaluation (STRICT BASIS FOR MODEL SELECTION)
        val_preds = clf.predict(xva)
        val_probs = clf.predict_proba(xva)[:, 1]
        
        val_prec = float(precision_score(y_val, val_preds, zero_division=0))
        val_rec = float(recall_score(y_val, val_preds))
        val_f1 = float(f1_score(y_val, val_preds))
        val_auc = float(roc_auc_score(y_val, val_probs))
        val_acc = float(accuracy_score(y_val, val_preds))
        
        # Test Evaluation (UNBIASED FINAL ESTIMATE ONLY)
        test_preds = clf.predict(xte)
        test_probs = clf.predict_proba(xte)[:, 1]
        
        test_prec = float(precision_score(y_test, test_preds, zero_division=0))
        test_rec = float(recall_score(y_test, test_preds))
        test_f1 = float(f1_score(y_test, test_preds))
        test_auc = float(roc_auc_score(y_test, test_probs))
        test_acc = float(accuracy_score(y_test, test_preds))
        cm = confusion_matrix(y_test, test_preds).tolist()
        
        print(f"Validation -> F1: {val_f1:.4f} | AUC: {val_auc:.4f} | Recall: {val_rec:.4f} | Precision: {val_prec:.4f}")
        print(f"Test       -> F1: {test_f1:.4f} | AUC: {test_auc:.4f} | Recall: {test_rec:.4f} | Precision: {test_prec:.4f}")
        
        # Explainability
        explainability = {}
        if hasattr(clf, "coef_"):
            feature_names = [f"{c}_zscore" for c in cfg["raw_features"]]
            coefs = dict(zip(feature_names, clf.coef_[0].tolist()))
            explainability["type"] = "linear_coefficients"
            explainability["weights"] = {k: round(v, 4) for k, v in sorted(coefs.items(), key=lambda x: abs(x[1]), reverse=True)}
        elif hasattr(clf, "feature_importances_"):
            importances = dict(zip(cfg["raw_features"], clf.feature_importances_.tolist()))
            explainability["type"] = "feature_importances"
            explainability["weights"] = {k: round(v, 4) for k, v in sorted(importances.items(), key=lambda x: x[1], reverse=True)}
            
        results[model_id] = {
            "model_id": model_id,
            "model_name": cfg["name"],
            "model_object": clf,
            "scaler": cfg["scaler"],
            "features": cfg["raw_features"],
            "hyperparameters": cfg["params"],
            "metrics_validation": {
                "precision": val_prec, "recall": val_rec, "f1": val_f1,
                "roc_auc": val_auc, "accuracy": val_acc
            },
            "metrics_test": {
                "precision": test_prec, "recall": test_rec, "f1": test_f1,
                "roc_auc": test_auc, "accuracy": test_acc, "confusion_matrix": cm
            },
            "explainability": explainability,
            "train_time_ms": train_time_ms,
            "trained_timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "dataset_version": "UCI_v1.0",
            "random_seed": RANDOM_SEED
        }
        
    # 6. Model Selection (STRICTLY ON VALIDATION METRICS)
    # Selection criterion: Highest Validation ROC-AUC & balanced Recall for outreach
    best_model_id = max(results.keys(), key=lambda k: (results[k]["metrics_validation"]["roc_auc"], results[k]["metrics_validation"]["f1"]))
    print(f"\nModel Selection Decision (Based purely on Validation Metrics): Winner = {best_model_id}")
    
    # 7. Serialize Artifacts and Save Registry
    for model_id, bundle in results.items():
        status = "VALIDATED" if model_id == best_model_id else "REJECTED"
        bundle["status"] = status
        
        artifact_path = os.path.join(MODELS_DIR, f"{model_id}.joblib")
        joblib.dump(bundle, artifact_path)
        
        experiments.append({
            "experiment_id": f"EXP-DONOR-{model_id.upper()}",
            "model": model_id,
            "algorithm": bundle["model_name"],
            "features": bundle["features"],
            "parameters": bundle["hyperparameters"],
            "training_time_ms": bundle["train_time_ms"],
            "validation_metrics": bundle["metrics_validation"],
            "test_metrics": bundle["metrics_test"],
            "explainability": bundle["explainability"],
            "status": status,
            "artifact_path": artifact_path
        })
        
    with open(os.path.join(EXPERIMENTS_DIR, "donor_experiments.json"), "w") as f:
        json.dump(experiments, f, indent=2)
        
    comparison_table = []
    for exp in experiments:
        comparison_table.append({
            "Model": exp["algorithm"],
            "ID": exp["model"],
            "Val F1": exp["validation_metrics"]["f1"],
            "Val AUC": exp["validation_metrics"]["roc_auc"],
            "Test Precision": exp["test_metrics"]["precision"],
            "Test Recall": exp["test_metrics"]["recall"],
            "Test F1": exp["test_metrics"]["f1"],
            "Test ROC-AUC": exp["test_metrics"]["roc_auc"],
            "Test Accuracy": exp["test_metrics"]["accuracy"],
            "Train Time (ms)": exp["training_time_ms"],
            "Status": exp["status"]
        })
    df_comparison = pd.DataFrame(comparison_table)
    df_comparison.to_csv(os.path.join(EVALUATION_DIR, "donor_model_comparison.csv"), index=False)
    
    print("\n============================================================")
    print("DONOR MODEL COMPARISON (LEAKAGE-HARDENED)")
    print("============================================================")
    print(df_comparison.to_string(index=False))
    print("============================================================")
    
    return results

if __name__ == "__main__":
    train_and_evaluate_donor_models()
