# LIFELINK AI — Intelligent Blood Supply Chain & Emergency Logistics

> *"Predicting Demand. Optimizing Supply. Saving Lives."*

LIFELINK AI is an AI-powered decision support platform bridging blood demand forecasting, inventory management, donor mobilization, and rapid emergency dispatch.

---

## Architecture Overview

```
React Frontend (Dashboard & Triage Portal)
       ↓ (HTTPS REST / JSON, JWT Bearer)
Node.js + Express Gateway (Authentication, Business Logic, Audit Logging)
       ↓ (Internal REST / Trace ID)        ↓ (Mongoose Wire)
Python FastAPI Service (ML Inference)    MongoDB (Operational Persistence)
       ↓
Frozen ML Models (.joblib)
```

---

## Services & Ports

| Service | Technology | Port | Documentation |
| :--- | :--- | :---: | :--- |
| **Backend API Gateway** | Node.js (v24), Express | `5000` | [backend/](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/backend) |
| **ML Inference Service** | Python (3.12), FastAPI, Uvicorn | `8000` | [ml_service/](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/ml_service) |
| **Operational Database**| MongoDB | `27017` | Collections: `predictions`, `agent_logs`, etc. |

---

## Quickstart Guide

### 1. Python Environment Setup
```bash
# Activate virtual environment
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Start ML Prediction Service (FastAPI)
```bash
python -m uvicorn ml_service.app.main:app --host 127.0.0.1 --port 8000
```
OpenAPI documentation: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### 3. Start Node.js Backend Gateway
```bash
cd backend
npm install
npm start
```
API endpoints:
- `GET http://localhost:5000/api/health`
- `GET http://localhost:5000/api/models`
- `POST http://localhost:5000/api/predict/donor-return`
- `POST http://localhost:5000/api/predict/demand`

---

## Running Test Suites

```bash
# 1. Run Python ML test suite (Data pipeline + ML models + FastAPI + E2E integration)
.\venv\Scripts\pytest.exe -v

# 2. Run Node.js Backend test suite
cd backend
npm test
```

---

## Project Documentation
- **[System Architecture](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/ARCHITECTURE.md)**
- **[Machine Learning Model Card](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/ML_MODEL_CARD.md)**
- **[Phase 3 Integration Report](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/docs/phase-3-report.md)**
- **[Data Dictionary](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/DATA_DICTIONARY.md)**
- **[Changelog](file:///c:/Users/abhin/Desktop/LifeLink_ai_final/CHANGELOG.md)**
