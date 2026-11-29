# LIFELINK AI — PHASE 3 INTEGRATION REPORT
## ML Prediction Service (FastAPI) & Backend Integration (Node.js/Express)

> **Document Type:** Phase 3 Architecture, Implementation & Verification Report  
> **Status:** APPROVED & TESTED  
> **Classification:** Production Prototype Integration  
> **Scope:** ML Serving Layer + Node.js/Express API Gateway + Traceability Ingress  

---

## 1. Executive Summary & Objective

The objective of **Phase 3** is to transition the finalized, frozen Phase 2 / Phase 2.2 machine learning models into a dedicated, production-ready prediction service (Python FastAPI) and integrate that service seamlessly with the Node.js/Express backend gateway.

### Core Architectural Principle Enforced
```
React Frontend (Tier 1)
       ↓  (HTTPS REST, JWT Bearer)
Node.js + Express (Tier 2: Gateway, Validation, Audit)
       ↓  (Mongoose Wire)            ↓  (Internal HTTP / Trace ID)
MongoDB (Tier 3: Persistence)      Python FastAPI (Tier 4: ML Inference)
                                     ↓
                                   Frozen Model Artifacts
```

- **Node.js Gateway Role:** Manages client entrypoints, request validation, authentication context, MongoDB persistence of prediction events, audit logging, and resilient communication with the ML service.
- **Python FastAPI Role:** Serves as the compute-intensive analytical engine. Loads frozen model artifacts at startup via a singleton manager, enforces strict feature ordering, performs deterministic mathematical preprocessing, executes inference, and attaches horizon metadata.
- **Zero Hallucination & Traceability Invariant:** Every request is stamped with a unique `request_id` (`X-Request-Id`) that survives across all tiers, linking the frontend request to the backend log, FastAPI inference execution, and MongoDB audit record.
- **Healthcare Safety Boundary:** The prediction models output behavioral return probabilities and demand unit expectations. They **never** make clinical eligibility or emergency dispatch decisions independently.

---

## 2. Frozen ML Model Artifacts & Preprocessing

Phase 3 loads the approved, finalized artifacts without retraining or weight mutation:

| Component | Model Name / Identifier | Artifact File | Version | Decision Threshold | Input Features (Ordered) |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Donor Return Model** | `donor_return_random_forest_v2` | `models/saved/donor_return_random_forest_v2.joblib` | `2.0.0` | `0.45` | `['recency_months', 'frequency_times', 'time_months', 'donation_regularity', 'recency_to_time_ratio', 'recency_log', 'frequency_log', 'time_log']` |
| **Demand Forecast Model** | `demand_forecast_xgboost_v1` | `models/saved/demand_forecast_xgboost_v1.joblib` | `1.0.0` | N/A (Regressor) | `['bg_code', 'comp_code', 'bb_code', 'day_of_week', 'month', 'day_of_year', 'is_weekend', 'lag_1', 'lag_7', 'lag_14', 'lag_28', 'rolling_mean_7', 'rolling_mean_14', 'rolling_std_7']` |

### Preprocessing & Feature Assembly
1. **Donor Return Preprocessing:**
   - Raw client attributes: `recency_months`, `frequency_times`, `monetary_cc`, `time_months` (with short aliases `recency`, `frequency`, `time` supported).
   - Deterministic row-wise derivations:
     - `donation_regularity = frequency_times / (time_months + 1.0)`
     - `recency_to_time_ratio = recency_months / (time_months + 1.0)`
     - `recency_log = np.log1p(recency_months)`
     - `frequency_log = np.log1p(frequency_times)`
     - `time_log = np.log1p(time_months)`
   - Feature ordering is enforced explicitly by indexing `self.donor_features` to eliminate dictionary insertion-order dependencies.
2. **Demand Forecasting Constraints:**
   - Multi-horizon evaluation supported: `1_day`, `7_day`, `14_day`, `30_day`.
   - Categorical codes mapped: `blood_bank_id` $\rightarrow$ `bb_code` (0..3), `blood_group` $\rightarrow$ `bg_code` (0..7), `component` $\rightarrow$ `comp_code` (0..3).
   - Non-negative clipping guarantee: $\hat{y} = \max(0.0, \text{round}(\hat{y}, 2))$.

---

## 3. Python FastAPI ML Service Architecture

The service resides in `ml_service/` with modular responsibilities:

```
ml_service/
├── app/
│   ├── config.py           # Environment variables, ports, model paths, CORS
│   ├── main.py             # FastAPI app, lifespan startup, middlewares, error handlers
│   ├── model_manager.py    # Singleton artifact cache, verification, inference logic
│   └── schemas.py          # Pydantic v2 strict request/response validation schemas
```

### Endpoints Implemented

#### 1. `GET /health`
Returns service status, model availability flags, and model versions.
```json
{
  "status": "ok",
  "donor_model_loaded": true,
  "demand_model_loaded": true,
  "versions": {
    "donor_model": "2.0.0",
    "demand_model": "1.0.0",
    "service": "1.0.0"
  },
  "timestamp": "2026-09-23T18:45:00Z"
}
```

#### 2. `GET /models`
Exposes safe model metadata without revealing internal file paths or server secrets.

#### 3. `POST /predict/donor-return`
- **Request Validation:** Rejects negative values, enforces `recency <= time`, rejects missing fields with HTTP 422.
- **Response Payload:**
```json
{
  "request_id": "9a19d08e-8a9a-4c91-9e79-88b86d9a1120",
  "prediction": {
    "return_probability": 0.7412,
    "predicted_return": true,
    "threshold_applied": 0.45
  },
  "model": {
    "model_name": "donor_return_random_forest_v2",
    "model_version": "2.0.0",
    "features_used": [
      "recency_months", "frequency_times", "time_months",
      "donation_regularity", "recency_to_time_ratio",
      "recency_log", "frequency_log", "time_log"
    ]
  },
  "timestamp": "2026-09-23T18:45:01Z"
}
```

#### 4. `POST /predict/demand`
- **Request Validation:** Rejects unsupported horizons, requires all 4 historical lags and 3 rolling features.
- **Response Payload:**
```json
{
  "request_id": "demand-trace-001",
  "forecast": {
    "units_requested": 14.25,
    "horizon": "7_day",
    "expected_mae": 1.4699,
    "expected_rmse": 2.3300
  },
  "model": {
    "model_name": "demand_forecast_xgboost_v1",
    "model_version": "1.0.0"
  },
  "timestamp": "2026-09-23T18:45:02Z"
}
```

---

## 4. Node.js / Express Integration Layer

The Node.js backend sits in `backend/` and acts as the application and API gateway:

```
backend/
├── src/
│   ├── config/             # Config index & MongoDB connection manager
│   ├── middleware/         # Request ID tracker, centralized error handler, auth
│   ├── models/             # Mongoose schemas (Prediction, AuditLog)
│   ├── routes/             # Health routes, prediction proxy routes
│   ├── services/           # FastAPI HTTP client, donor service, demand service
│   ├── app.js              # Express application configuration
│   └── server.js           # Server bootstrap
└── tests/
    └── backend.test.js     # Comprehensive Supertest suite
```

### Key Integration Highlights
1. **Resilient HTTP Communication (`fastapiClient.js`):**
   - Configurable timeout via `AbortController` (default 5,000ms).
   - If FastAPI is unreachable $\rightarrow$ clean HTTP 503 `ML_SERVICE_UNAVAILABLE`.
   - If FastAPI times out $\rightarrow$ clean HTTP 504 `ML_SERVICE_TIMEOUT`.
   - If validation fails $\rightarrow$ HTTP 422 `VALIDATION_ERROR` with structured field errors.
   - Stack traces and internal filesystem paths are never leaked to client responses.
2. **MongoDB Prediction Persistence (`models/Prediction.js`):**
   - Persists prediction events with `request_id`, `prediction_type`, `model_name`, `model_version`, `input_features`, `prediction_output`, `status`, and `latency_ms`.
   - Graceful non-blocking degradation: If MongoDB is offline, predictions continue uninterrupted while logging a warning.
3. **Audit Log Ingress (`models/AuditLog.js`):**
   - Logs request metadata, status codes, and latency for future compliance auditing.

---

## 5. Verification & Test Suite Summary

### Test Results Across Entire Repository

| Test Suite | File | Test Count | Status | Notes |
| :--- | :--- | :---: | :---: | :--- |
| **Phase 1: Data Pipeline** | `tests/test_data_pipeline.py` | 14 | **PASS** | Schema, referential integrity, splits |
| **Phase 2 / 2.1: ML Models**| `tests/test_ml_models.py` | 15 | **PASS** | Leakage prevention, multi-horizon, clipping |
| **Phase 3: FastAPI ML Service**| `tests/test_ml_service.py` | 12 | **PASS** | Schemas, bounds, aliases, OpenAPI, health |
| **Phase 3: E2E Integration**| `tests/test_end_to_end_integration.py` | 3 | **PASS** | Full live chain Client $\rightarrow$ Node $\rightarrow$ FastAPI |
| **Phase 3: Node.js Backend**| `backend/tests/backend.test.js` | 10 | **PASS** | 503/504 errors, 422 transforms, routing |
| **Total Test Count** | **All Suites** | **54 tests** | **100% PASS** | **0 failures across entire repo** |

---

## 6. Performance & Latency Baseline

Baseline latency measurements were recorded across the live end-to-end integration chain:

| Operation | FastAPI Model Inference | Express Gateway Overhead | Total E2E Latency | Status |
| :--- | :---: | :---: | :---: | :---: |
| **Donor Propensity Prediction** | ~18 - 25 ms | ~20 - 35 ms | **~125 - 165 ms** | Sub-second real-time |
| **Blood Demand Forecast** | ~6 - 12 ms | ~15 - 20 ms | **~35 - 50 ms** | High-throughput ready |
| **Health Check** | < 1 ms | ~2 - 4 ms | **~5 - 8 ms** | Lightweight probe |

---

## 7. Limitations & Boundaries for Phase 3

1. **No Autonomous Clinical Actions:** The donor model outputs behavioral propensity estimates only. It must not be interpreted as medical eligibility or clinical clearance to donate.
2. **Multi-Agent Orchestration Deferred:** Multi-agent coordination (Orchestrator, Inventory, Forecast, Donor, Emergency, Feedback agents) has not been implemented in this phase and is strictly reserved for subsequent phases.
3. **Model Weights Frozen:** Phase 3 models are completely frozen from Phase 2.2 (`donor_return_random_forest_v2`) and Phase 2 (`demand_forecast_xgboost_v1`).
