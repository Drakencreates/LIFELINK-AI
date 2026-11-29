import time
import uuid
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request, status, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError

from ml_service.app.config import settings
from ml_service.app.schemas import (
    DonorPredictionRequest, DonorPredictionResponse,
    DemandPredictionRequest, DemandPredictionResponse,
    HealthResponse, ModelInfoResponse
)
from ml_service.app.model_manager import model_manager

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [request_id=%(request_id)s] %(message)s"
)
logger = logging.getLogger("ml_service")

# Custom log filter for injecting request_id into logs
class RequestIdFilter(logging.Filter):
    def filter(self, record):
        if not hasattr(record, "request_id"):
            record.request_id = "system"
        return True

logger.addFilter(RequestIdFilter())

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Load frozen model artifacts
    logger.info("Initializing ML Service — Loading frozen model artifacts...", extra={"request_id": "startup"})
    try:
        model_manager.load_artifacts()
        logger.info("All model artifacts successfully loaded and validated.", extra={"request_id": "startup"})
    except Exception as e:
        logger.critical(f"Failed to load model artifacts at startup: {e}", extra={"request_id": "startup"})
        raise e
    yield
    # Shutdown
    logger.info("Shutting down ML Service.", extra={"request_id": "shutdown"})

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="LIFELINK AI — Dedicated ML Prediction Service for Donor Propensity & Blood Demand Forecasting.",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Request ID & Latency Tracking Middleware
@app.middleware("http")
async def trace_and_log_middleware(request: Request, call_next):
    # Preserve client x-request-id if provided, else generate UUID
    req_id = request.headers.get("x-request-id") or request.headers.get("X-Request-Id") or str(uuid.uuid4())
    request.state.request_id = req_id
    
    start_time = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
    
    # Attach request ID to response headers
    response.headers["X-Request-Id"] = req_id
    response.headers["X-Inference-Latency-Ms"] = str(duration_ms)
    
    logger.info(
        f"{request.method} {request.url.path} -> Status {response.status_code} ({duration_ms}ms)",
        extra={"request_id": req_id}
    )
    return response

# Validation Error Handler
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    req_id = getattr(request.state, "request_id", "unknown")
    errors = []
    for err in exc.errors():
        loc = " -> ".join([str(l) for l in err.get("loc", [])])
        errors.append({"field": loc, "message": err.get("msg")})
        
    logger.warning(f"Validation failure: {errors}", extra={"request_id": req_id})
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "The request payload failed schema validation",
                "request_id": req_id,
                "details": errors
            }
        },
        headers={"X-Request-Id": req_id}
    )

# Generic Exception Handler
@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", "unknown")
    logger.error(f"Unhandled exception during prediction: {exc}", exc_info=True, extra={"request_id": req_id})
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_PREDICTION_ERROR",
                "message": "An unexpected error occurred during model inference",
                "request_id": req_id
            }
        },
        headers={"X-Request-Id": req_id}
    )

# ==============================================================================
# ENDPOINTS
# ==============================================================================

@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check(request: Request):
    """Health check endpoint indicating service and model availability."""
    req_id = getattr(request.state, "request_id", "unknown")
    return HealthResponse(
        status="ok",
        donor_model_loaded=model_manager.donor_model is not None,
        demand_model_loaded=model_manager.demand_model is not None,
        versions={
            "donor_model": model_manager.donor_version,
            "demand_model": model_manager.demand_version,
            "service": settings.APP_VERSION
        },
        timestamp=datetime.now(timezone.utc).isoformat()
    )

@app.get("/models", response_model=ModelInfoResponse, tags=["System"])
async def get_models_info(request: Request):
    """Returns safe metadata regarding loaded model architectures and versions."""
    meta = model_manager.get_models_metadata()
    return ModelInfoResponse(
        status="ok",
        models=meta,
        timestamp=datetime.now(timezone.utc).isoformat()
    )

@app.post("/predict/donor-return", response_model=DonorPredictionResponse, tags=["Inference"])
async def predict_donor_return(req: DonorPredictionRequest, request: Request):
    """
    Predicts donor return propensity using the frozen Phase 2.2 model.
    Applies deterministic domain feature engineering and frozen decision threshold.
    """
    req_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    try:
        pred_dict = model_manager.predict_donor_return(req)
        return DonorPredictionResponse(
            request_id=req_id,
            prediction={
                "return_probability": pred_dict["return_probability"],
                "predicted_return": pred_dict["predicted_return"],
                "threshold_applied": pred_dict["threshold_applied"]
            },
            model={
                "model_name": pred_dict["model_name"],
                "model_version": pred_dict["model_version"],
                "features_used": pred_dict["features_used"]
            },
            timestamp=datetime.now(timezone.utc).isoformat()
        )
    except Exception as e:
        logger.error(f"Inference error in donor prediction: {e}", extra={"request_id": req_id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference computation failed: {str(e)}"
        )

@app.post("/predict/demand", response_model=DemandPredictionResponse, tags=["Inference"])
async def predict_blood_demand(req: DemandPredictionRequest, request: Request):
    """
    Predicts blood unit demand using the frozen Phase 2 XGBoost model.
    Enforces non-negative demand constraint and returns expected horizon accuracy.
    """
    req_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    try:
        pred_dict = model_manager.predict_demand(req)
        return DemandPredictionResponse(
            request_id=req_id,
            forecast={
                "units_requested": pred_dict["units_requested"],
                "horizon": pred_dict["horizon"],
                "expected_mae": pred_dict["expected_mae"],
                "expected_rmse": pred_dict["expected_rmse"]
            },
            model={
                "model_name": pred_dict["model_name"],
                "model_version": pred_dict["model_version"]
            },
            timestamp=datetime.now(timezone.utc).isoformat()
        )
    except Exception as e:
        logger.error(f"Inference error in demand forecasting: {e}", extra={"request_id": req_id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference computation failed: {str(e)}"
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("ml_service.app.main:app", host=settings.HOST, port=settings.PORT, reload=False)
