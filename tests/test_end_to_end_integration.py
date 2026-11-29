"""
End-to-End Integration & Latency Baseline Verification for Phase 3.

Validates the complete chain:
Client HTTP Request -> Express Gateway (Node.js) -> FastAPI ML Service (Python) -> Frozen ML Artifacts -> Express Response

Verifies:
1. End-to-end donor return prediction
2. End-to-end blood demand forecasting
3. Request ID persistence across the entire multi-tier chain
4. Model version preservation (Donor v2.0.0, Demand v1.0.0)
5. Idempotent reproducibility (identical inputs -> identical output)
6. Latency measurement baseline across tiers
"""

import os
import sys
import time
import uuid
import socket
import subprocess
import requests
import pytest

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

FASTAPI_PORT = 8011
EXPRESS_PORT = 5011

def get_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("", 0))
        return s.getsockname()[1]

@pytest.fixture(scope="module")
def live_services():
    fastapi_p = get_free_port()
    express_p = get_free_port()
    
    # 1. Start FastAPI Process
    env_fastapi = os.environ.copy()
    env_fastapi["ML_PORT"] = str(fastapi_p)
    env_fastapi["PYTHONPATH"] = BASE_DIR
    
    python_exe = os.path.join(BASE_DIR, "venv", "Scripts", "python.exe")
    fastapi_proc = subprocess.Popen(
        [python_exe, "-m", "uvicorn", "ml_service.app.main:app", "--host", "127.0.0.1", "--port", str(fastapi_p)],
        cwd=BASE_DIR,
        env=env_fastapi,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )
    
    # 2. Wait for FastAPI to be healthy
    fastapi_url = f"http://127.0.0.1:{fastapi_p}"
    ready = False
    for _ in range(30):
        try:
            r = requests.get(f"{fastapi_url}/health", timeout=1)
            if r.status_code == 200:
                ready = True
                break
        except Exception:
            time.sleep(0.3)
            
    if not ready:
        fastapi_proc.kill()
        raise RuntimeError("FastAPI service failed to start during integration test fixture")
        
    # 3. Start Express Process
    env_express = os.environ.copy()
    env_express["PORT"] = str(express_p)
    env_express["ML_SERVICE_URL"] = fastapi_url
    
    express_proc = subprocess.Popen(
        ["node", "src/server.js"],
        cwd=os.path.join(BASE_DIR, "backend"),
        env=env_express,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )
    
    # 4. Wait for Express to be healthy
    express_url = f"http://127.0.0.1:{express_p}"
    express_ready = False
    for _ in range(30):
        try:
            r = requests.get(f"{express_url}/api/health", timeout=1)
            if r.status_code in [200, 503]: # 200 if mongo mock or healthy, 503 if mongo degraded
                express_ready = True
                break
        except Exception:
            time.sleep(0.3)
            
    if not express_ready:
        fastapi_proc.kill()
        express_proc.kill()
        raise RuntimeError("Express backend failed to start during integration test fixture")
        
    yield {
        "fastapi_url": fastapi_url,
        "express_url": express_url
    }
    
    # Cleanup
    express_proc.terminate()
    fastapi_proc.terminate()
    express_proc.wait(timeout=5)
    fastapi_proc.wait(timeout=5)

def test_e2e_donor_prediction(live_services):
    """Verifies end-to-end donor prediction through Express to FastAPI and back."""
    express_url = live_services["express_url"]
    custom_trace_id = f"e2e-trace-{uuid.uuid4()}"
    
    payload = {
        "recency": 2.0,
        "frequency": 6.0,
        "time": 24.0
    }
    
    t0 = time.perf_counter()
    res = requests.post(
        f"{express_url}/api/predict/donor-return",
        json=payload,
        headers={"X-Request-Id": custom_trace_id},
        timeout=5
    )
    total_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    
    assert res.status_code == 200
    data = res.json()
    
    # Traceability assertions
    assert data["request_id"] == custom_trace_id
    assert res.headers.get("X-Request-Id") == custom_trace_id
    
    # Model and Prediction assertions
    assert data["model"]["model_version"] == "2.0.0"
    assert data["model"]["model_name"] == "donor_return_random_forest_v2"
    assert 0.0 <= data["prediction"]["return_probability"] <= 1.0
    assert data["prediction"]["threshold_applied"] == 0.45
    assert isinstance(data["prediction"]["predicted_return"], bool)
    
    print(f"\n[E2E Latency] Donor Prediction Total Latency: {total_latency_ms}ms (Server reported: {data.get('latency_ms')}ms)")

def test_e2e_demand_forecasting(live_services):
    """Verifies end-to-end demand forecasting through Express to FastAPI and back."""
    express_url = live_services["express_url"]
    custom_trace_id = f"e2e-demand-trace-{uuid.uuid4()}"
    
    payload = {
        "blood_bank_id": "BB-001",
        "blood_group": "O+",
        "component": "PRBC",
        "horizon": "7_day",
        "date": "2026-05-01",
        "lag_1": 14.0,
        "lag_7": 13.0,
        "lag_14": 15.0,
        "lag_28": 12.0,
        "rolling_mean_7": 13.5,
        "rolling_mean_14": 13.2,
        "rolling_std_7": 1.4
    }
    
    t0 = time.perf_counter()
    res = requests.post(
        f"{express_url}/api/predict/demand",
        json=payload,
        headers={"X-Request-Id": custom_trace_id},
        timeout=5
    )
    total_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    
    assert res.status_code == 200
    data = res.json()
    
    # Traceability assertions
    assert data["request_id"] == custom_trace_id
    assert res.headers.get("X-Request-Id") == custom_trace_id
    
    # Model and Forecast assertions
    assert data["model"]["model_version"] == "1.0.0"
    assert data["model"]["model_name"] == "demand_forecast_xgboost_v1"
    assert data["forecast"]["units_requested"] >= 0.0
    assert data["forecast"]["horizon"] == "7_day"
    assert data["forecast"]["expected_mae"] is not None
    
    print(f"\n[E2E Latency] Demand Forecast Total Latency: {total_latency_ms}ms (Server reported: {data.get('latency_ms')}ms)")

def test_e2e_reproducibility(live_services):
    """Verifies that identical calls yield identical predictions (idempotence)."""
    express_url = live_services["express_url"]
    
    payload = {
        "recency": 3.0,
        "frequency": 4.0,
        "time": 15.0
    }
    
    res1 = requests.post(f"{express_url}/api/predict/donor-return", json=payload, timeout=5).json()
    res2 = requests.post(f"{express_url}/api/predict/donor-return", json=payload, timeout=5).json()
    
    assert res1["prediction"]["return_probability"] == res2["prediction"]["return_probability"]
    assert res1["prediction"]["predicted_return"] == res2["prediction"]["predicted_return"]
