# LIFELINK AI — SETUP & DEVELOPMENT GUIDE

> **Status:** Phase 0 Baseline  
> **Environment Standards:** Node.js >= 20.x, Python 3.12.x / 3.13.x, MongoDB 6.x / 7.x  

---

## 1. System Requirements & Prerequisites

- **Operating System:** Windows 10/11, macOS, or Linux
- **Node.js:** v20.x or v22.x+ (Installed environment: `v24.20.0`, npm `11.19.0`)
- **Python:** Python 3.12.x recommended (Installed available: `3.12`, `3.13`, `3.14`)
- **Git:** Git 2.40+ (Installed: `2.53.0.windows.2`)
- **Database:** MongoDB Community Server or MongoDB Atlas cluster URI

---

## 2. Target Workspace Layout

```
lifelink-ai/
├── frontend/             # React + Vite + TypeScript Client App
├── backend/              # Node.js + Express API Server & RBAC Engine
├── ml-service/           # Python + FastAPI ML & Inference Service
│   ├── agents/           # Specialist AI Agents & Orchestration
│   ├── models/           # Scikit-Learn / XGBoost Model Pipeline Modules
│   ├── preprocessing/    # Feature Engineering & Scalers
│   └── evaluation/       # Drift & Metric Evaluation Scripts
├── data/
│   ├── raw/              # Raw datasets (e.g. UCI Transfusion)
│   ├── processed/        # Cleaned / Encoded training arrays
│   └── synthetic/        # Labelled synthetic demand time series
├── models/
│   └── saved/            # Serialized model artifacts (.joblib, .json)
├── docs/                 # System, ML & API specifications
│   └── architecture/
├── scripts/              # Migration, seeding & utility scripts
└── tests/                # Unit, integration & E2E test suites
```

---

## 3. Planned Service Configuration

### A. Backend (`backend/.env.example`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/lifelink_ai
JWT_SECRET=your_jwt_secret_min_32_characters_here
JWT_EXPIRES_IN=1h
ML_SERVICE_URL=http://localhost:8000
CORS_ORIGIN=http://localhost:5173
```

### B. ML Service (`ml-service/.env.example`)
```env
PORT=8000
HOST=0.0.0.0
DEBUG=True
ENVIRONMENT=development
MODEL_DIR=../models/saved
DATA_DIR=../data
```

### C. Frontend (`frontend/.env.example`)
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 4. Execution Commands (Phase-by-Phase Reference)

### Backend (When implemented in Phase 2):
```bash
cd backend
npm install
npm run dev
```

### ML Service (When implemented in Phase 1 / 3):
```bash
cd ml-service
py -3.12 -m venv venv
.\venv\Scripts\activate      # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend (When implemented in Phase 4):
```bash
cd frontend
npm install
npm run dev
```
