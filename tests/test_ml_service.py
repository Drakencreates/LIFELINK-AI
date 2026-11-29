"""
Unit and API integration tests for LIFELINK AI FastAPI ML Service.

Verifies:
1. /health endpoint and model loading status
2. /models endpoint and metadata integrity
3. /predict/donor-return endpoint with valid payload
4. /predict/donor-return rejection of missing fields
5. /predict/donor-return rejection of invalid timeline (recency > time)
6. /predict/donor-return rejection of negative values
7. /predict/donor-return alias support ('recency' vs 'recency_months')
8. /predict/demand endpoint with valid payload across horizons (1d, 7d, 14d, 30d)
9. /predict/demand rejection of invalid horizon
10. /predict/demand non-negative clipping constraint
11. Request ID preservation & propagation
12. Deterministic inference reproducibility
13. OpenAPI schema generation (/openapi.json)
"""

import os
import sys
import pytest

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from fastapi.testclient import TestClient

from ml_service.app.main import app
from ml_service.app.model_manager import model_manager

@pytest.fixture(scope="module")
def client():
    # Model artifacts are loaded via app lifespan
    with TestClient(app) as test_client:
        yield test_client

def test_health_endpoint(client):
    """Verifies that /health returns 200, status ok, and model load flags."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["donor_model_loaded"] is True
    assert data["demand_model_loaded"] is True
    assert "versions" in data
    assert data["versions"]["donor_model"] == "2.0.0"

def test_models_info_endpoint(client):
    """Verifies safe model metadata without exposing internal secrets."""
    response = client.get("/models")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "donor_model" in data["models"]
    assert "demand_model" in data["models"]
    
    donor_meta = data["models"]["donor_model"]
    assert donor_meta["model_version"] == "2.0.0"
    assert donor_meta["decision_threshold"] == 0.45
    assert len(donor_meta["features"]) == 8
    
    demand_meta = data["models"]["demand_model"]
    assert demand_meta["model_version"] == "1.0.0"
    assert set(demand_meta["supported_horizons"]) == {"1_day", "7_day", "14_day", "30_day"}

def test_predict_donor_return_valid(client):
    """Verifies successful prediction for valid donor input."""
    payload = {
        "recency_months": 2.0,
        "frequency_times": 6.0,
        "monetary_cc": 1500.0,
        "time_months": 24.0
    }
    custom_req_id = "test-donor-req-001"
    response = client.post("/predict/donor-return", json=payload, headers={"X-Request-Id": custom_req_id})
    assert response.status_code == 200
    data = response.json()
    
    assert data["request_id"] == custom_req_id
    assert response.headers["X-Request-Id"] == custom_req_id
    assert "prediction" in data
    assert 0.0 <= data["prediction"]["return_probability"] <= 1.0
    assert isinstance(data["prediction"]["predicted_return"], bool)
    assert data["prediction"]["threshold_applied"] == 0.45
    assert data["model"]["model_version"] == "2.0.0"

def test_predict_donor_return_aliases(client):
    """Verifies that short aliases (recency, frequency, time) work seamlessly."""
    payload = {
        "recency": 1.0,
        "frequency": 3.0,
        "time": 10.0
    }
    response = client.post("/predict/donor-return", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "return_probability" in data["prediction"]

def test_predict_donor_missing_fields(client):
    """Verifies that missing required donor fields return 422 Unprocessable Entity."""
    payload = {
        "recency_months": 2.0
        # missing frequency and time
    }
    response = client.post("/predict/donor-return", json=payload)
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_predict_donor_invalid_timeline(client):
    """Verifies rejection when recency exceeds time (physically impossible in donor history)."""
    payload = {
        "recency_months": 30.0,
        "frequency_times": 2.0,
        "time_months": 10.0 # Cannot have last donation 30m ago when first donation was 10m ago!
    }
    response = client.post("/predict/donor-return", json=payload)
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_predict_donor_negative_bounds(client):
    """Verifies rejection of negative values."""
    payload = {
        "recency_months": -2.0,
        "frequency_times": 0.0,
        "time_months": 10.0
    }
    response = client.post("/predict/donor-return", json=payload)
    assert response.status_code == 422

def test_predict_demand_valid(client):
    """Verifies successful blood demand forecast across different horizons."""
    for horizon in ["1_day", "7_day", "14_day", "30_day"]:
        payload = {
            "blood_bank_id": "BB-001",
            "blood_group": "O+",
            "component": "PRBC",
            "horizon": horizon,
            "date": "2026-04-15",
            "lag_1": 12.0,
            "lag_7": 14.0,
            "lag_14": 11.0,
            "lag_28": 15.0,
            "rolling_mean_7": 13.0,
            "rolling_mean_14": 12.5,
            "rolling_std_7": 1.8
        }
        req_id = f"test-demand-{horizon}"
        response = client.post("/predict/demand", json=payload, headers={"X-Request-Id": req_id})
        assert response.status_code == 200
        data = response.json()
        
        assert data["request_id"] == req_id
        assert data["forecast"]["horizon"] == horizon
        assert data["forecast"]["units_requested"] >= 0.0
        assert data["forecast"]["expected_mae"] is not None
        assert data["model"]["model_version"] == "1.0.0"

def test_predict_demand_invalid_horizon(client):
    """Verifies rejection when an unsupported horizon is requested."""
    payload = {
        "blood_bank_id": "BB-001",
        "blood_group": "O+",
        "component": "PRBC",
        "horizon": "60_day", # Unsupported
        "lag_1": 10.0,
        "lag_7": 10.0,
        "lag_14": 10.0,
        "lag_28": 10.0,
        "rolling_mean_7": 10.0,
        "rolling_mean_14": 10.0,
        "rolling_std_7": 1.0
    }
    response = client.post("/predict/demand", json=payload)
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_predict_demand_missing_lags(client):
    """Verifies rejection when lag features are omitted."""
    payload = {
        "blood_bank_id": "BB-001",
        "blood_group": "O+",
        "component": "PRBC"
        # Missing lags
    }
    response = client.post("/predict/demand", json=payload)
    assert response.status_code == 422

def test_prediction_determinism(client):
    """Verifies that identical inputs yield identical outputs (idempotent inference)."""
    payload = {
        "recency_months": 4.0,
        "frequency_times": 5.0,
        "time_months": 20.0
    }
    res1 = client.post("/predict/donor-return", json=payload).json()
    res2 = client.post("/predict/donor-return", json=payload).json()
    
    assert res1["prediction"]["return_probability"] == res2["prediction"]["return_probability"]
    assert res1["prediction"]["predicted_return"] == res2["prediction"]["predicted_return"]

def test_openapi_docs(client):
    """Verifies that OpenAPI documentation is generated correctly."""
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert "paths" in schema
    assert "/predict/donor-return" in schema["paths"]
    assert "/predict/demand" in schema["paths"]
    assert "/health" in schema["paths"]
    assert "/models" in schema["paths"]
