import os
import joblib
import numpy as np
import pandas as pd
from typing import Optional, Dict, Any

from ml_service.app.config import settings
from ml_service.app.schemas import DonorPredictionRequest, DemandPredictionRequest

class ModelManager:
    """
    Singleton Manager for cached ML models and preprocessing pipelines.
    Guarantees artifacts are loaded once at startup and reused safely.
    Enforces strict feature ordering and frozen decision thresholds.
    """
    
    _instance: Optional["ModelManager"] = None
    
    def __init__(self):
        self.donor_bundle: Optional[Dict[str, Any]] = None
        self.donor_model = None
        self.donor_features: list[str] = []
        self.donor_threshold: float = 0.50
        self.donor_version: str = "unknown"
        self.donor_name: str = "unknown"
        
        self.demand_bundle: Optional[Dict[str, Any]] = None
        self.demand_model = None
        self.demand_features: list[str] = []
        self.demand_horizons: Dict[str, Any] = {}
        self.demand_version: str = "unknown"
        self.demand_name: str = "unknown"
        
        self.is_loaded = False

    @classmethod
    def get_instance(cls) -> "ModelManager":
        if cls._instance is None:
            cls._instance = ModelManager()
        return cls._instance

    def load_artifacts(self):
        """Loads and verifies all frozen model artifacts."""
        models_dir = settings.MODELS_DIR
        
        # 1. Load Donor Model Artifact
        donor_path = os.path.join(models_dir, settings.DONOR_MODEL_FILE)
        if not os.path.exists(donor_path):
            fallback_path = os.path.join(models_dir, settings.DONOR_MODEL_FALLBACK_FILE)
            if os.path.exists(fallback_path):
                print(f"[ModelManager] WARNING: {donor_path} not found. Falling back to {fallback_path}")
                donor_path = fallback_path
            else:
                raise FileNotFoundError(f"[ModelManager] Critical error: Donor model artifact not found at {donor_path}")
                
        print(f"[ModelManager] Loading donor model artifact from: {donor_path}")
        self.donor_bundle = joblib.load(donor_path)
        self.donor_model = self.donor_bundle.get("model_object")
        self.donor_features = self.donor_bundle.get("features", [])
        self.donor_threshold = float(self.donor_bundle.get("threshold", 0.50))
        self.donor_version = str(self.donor_bundle.get("model_version", "1.0.0"))
        self.donor_name = str(self.donor_bundle.get("model_id", "donor_return_model"))
        
        if self.donor_model is None or not self.donor_features:
            raise ValueError(f"[ModelManager] Corrupted donor model artifact: missing model_object or features list")
            
        print(f"[ModelManager] Donor model successfully loaded. Version: {self.donor_version}, Threshold: {self.donor_threshold}")
        
        # 2. Load Demand Forecast Model Artifact
        demand_path = os.path.join(models_dir, settings.DEMAND_MODEL_FILE)
        if not os.path.exists(demand_path):
            raise FileNotFoundError(f"[ModelManager] Critical error: Demand model artifact not found at {demand_path}")
            
        print(f"[ModelManager] Loading demand forecast model artifact from: {demand_path}")
        self.demand_bundle = joblib.load(demand_path)
        self.demand_model = self.demand_bundle.get("model_object")
        self.demand_features = self.demand_bundle.get("features", [])
        self.demand_horizons = self.demand_bundle.get("horizon_metrics", {})
        self.demand_version = str(self.demand_bundle.get("model_version", "1.0.0"))
        self.demand_name = str(self.demand_bundle.get("model_id", "demand_forecast_xgboost_v1"))
        
        if self.demand_model is None or not self.demand_features:
            raise ValueError(f"[ModelManager] Corrupted demand model artifact: missing model_object or features list")
            
        print(f"[ModelManager] Demand model successfully loaded. Version: {self.demand_version}")
        self.is_loaded = True

    def predict_donor_return(self, req: DonorPredictionRequest) -> Dict[str, Any]:
        """
        Executes donor return propensity prediction:
        1. Derives required mathematical features deterministically (zero leakage).
        2. Orders features strictly matching self.donor_features.
        3. Applies predict_proba and frozen decision threshold.
        """
        if not self.is_loaded:
            self.load_artifacts()
            
        # Deterministic row-wise domain transformations
        recency = float(req.recency_months)
        frequency = float(req.frequency_times)
        time_m = float(req.time_months)
        
        donation_regularity = frequency / (time_m + 1.0)
        recency_to_time_ratio = recency / (time_m + 1.0)
        recency_log = float(np.log1p(recency))
        frequency_log = float(np.log1p(frequency))
        time_log = float(np.log1p(time_m))
        
        feature_dict = {
            "recency_months": recency,
            "frequency_times": frequency,
            "time_months": time_m,
            "donation_regularity": donation_regularity,
            "recency_to_time_ratio": recency_to_time_ratio,
            "recency_log": recency_log,
            "frequency_log": frequency_log,
            "time_log": time_log
        }
        
        # Enforce exact feature ordering expected by frozen model
        ordered_values = [feature_dict[feat] for feat in self.donor_features]
        X = pd.DataFrame([ordered_values], columns=self.donor_features)
        
        # Inference
        probs = self.donor_model.predict_proba(X)
        return_prob = float(probs[0, 1])
        predicted_return = bool(return_prob >= self.donor_threshold)
        
        return {
            "return_probability": round(return_prob, 4),
            "predicted_return": predicted_return,
            "threshold_applied": self.donor_threshold,
            "model_name": self.donor_name,
            "model_version": self.donor_version,
            "features_used": self.donor_features
        }

    def predict_demand(self, req: DemandPredictionRequest) -> Dict[str, Any]:
        """
        Executes blood demand forecasting:
        1. Assembles input feature vector matching self.demand_features strictly.
        2. Runs XGBoost regressor.
        3. Enforces non-negative demand constraint (clips < 0 to 0.0).
        4. Attaches expected horizon accuracy metrics.
        """
        if not self.is_loaded:
            self.load_artifacts()
            
        feature_dict = {
            "bg_code": req.bg_code,
            "comp_code": req.comp_code,
            "bb_code": req.bb_code,
            "day_of_week": req.day_of_week,
            "month": req.month,
            "day_of_year": req.day_of_year,
            "is_weekend": req.is_weekend,
            "lag_1": float(req.lag_1),
            "lag_7": float(req.lag_7),
            "lag_14": float(req.lag_14),
            "lag_28": float(req.lag_28),
            "rolling_mean_7": float(req.rolling_mean_7),
            "rolling_mean_14": float(req.rolling_mean_14),
            "rolling_std_7": float(req.rolling_std_7),
        }
        
        # Enforce exact feature ordering
        ordered_values = [feature_dict[feat] for feat in self.demand_features]
        X = pd.DataFrame([ordered_values], columns=self.demand_features)
        
        raw_pred = float(self.demand_model.predict(X)[0])
        clipped_pred = max(0.0, round(raw_pred, 2))
        
        horizon_info = self.demand_horizons.get(req.horizon, {})
        xgb_metrics = horizon_info.get("xgboost", {})
        expected_mae = round(float(xgb_metrics.get("mae")), 4) if "mae" in xgb_metrics else None
        expected_rmse = round(float(xgb_metrics.get("rmse")), 4) if "rmse" in xgb_metrics else None
        
        return {
            "units_requested": clipped_pred,
            "horizon": req.horizon,
            "expected_mae": expected_mae,
            "expected_rmse": expected_rmse,
            "model_name": self.demand_name,
            "model_version": self.demand_version
        }

    def get_models_metadata(self) -> Dict[str, Any]:
        """Returns safe model metadata without exposing internal secrets."""
        if not self.is_loaded:
            self.load_artifacts()
            
        return {
            "donor_model": {
                "model_name": self.donor_name,
                "model_version": self.donor_version,
                "decision_threshold": self.donor_threshold,
                "features": self.donor_features,
                "trained_timestamp": self.donor_bundle.get("trained_timestamp")
            },
            "demand_model": {
                "model_name": self.demand_name,
                "model_version": self.demand_version,
                "supported_horizons": list(self.demand_horizons.keys()),
                "features": self.demand_features,
                "trained_timestamp": self.demand_bundle.get("trained_timestamp")
            }
        }

model_manager = ModelManager.get_instance()
