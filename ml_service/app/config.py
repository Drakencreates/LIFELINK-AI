import os

class Settings:
    APP_NAME: str = "LIFELINK AI — Machine Learning Prediction Service"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    PORT: int = int(os.getenv("ML_PORT", "8000"))
    HOST: str = os.getenv("ML_HOST", "127.0.0.1")
    
    # Path to models directory
    BASE_DIR: str = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    MODELS_DIR: str = os.getenv("MODELS_DIR", os.path.join(BASE_DIR, "models", "saved"))
    
    # Model Artifact File Names
    DONOR_MODEL_FILE: str = os.getenv("DONOR_MODEL_FILE", "donor_return_random_forest_v2.joblib")
    DONOR_MODEL_FALLBACK_FILE: str = "donor_return_random_forest_v1.joblib"
    DEMAND_MODEL_FILE: str = os.getenv("DEMAND_MODEL_FILE", "demand_forecast_xgboost_v1.joblib")
    
    # CORS Origins
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:5000",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5000",
    ]

settings = Settings()
