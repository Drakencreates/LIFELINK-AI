# LIFELINK AI — CHANGELOG

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.4.0] - Phase 3 ML Service + Node/FastAPI Integration

### Added
- **Python FastAPI ML Prediction Service (`ml_service/`):**
  - High-performance, dedicated inference service serving frozen ML models (`donor_return_random_forest_v2` and `demand_forecast_xgboost_v1`).
  - Strict Pydantic v2 validation schemas with physical range and timeline invariant checks.
  - Endpoints: `POST /predict/donor-return`, `POST /predict/demand`, `GET /health`, `GET /models`.
  - Non-negative clipping guarantee for demand predictions and automated horizon metric reporting (1d, 7d, 14d, 30d).
  - Singleton `ModelManager` with startup artifact validation and strict feature ordering enforcement.
  - Request ID tracing middleware (`X-Request-Id`) and structured latency logging.
  - Comprehensive unit test suite in `tests/test_ml_service.py` (12/12 passing).
- **Node.js / Express Backend Gateway (`backend/`):**
  - API gateway tier decoupling frontend clients from the internal ML serving service.
  - Express routes: `POST /api/predict/donor-return`, `POST /api/predict/demand`, `GET /api/health`, `GET /api/models`.
  - Resilient `FastAPIClient` with `AbortController` timeout management (5000ms), 503 service unavailable mapping, and 422 error transformations.
  - MongoDB Mongoose persistence schemas (`Prediction` and `AuditLog`) with graceful offline fallback.
  - Comprehensive backend test suite in `backend/tests/backend.test.js` (10/10 passing).
- **Live End-to-End Integration Suite (`tests/test_end_to_end_integration.py`):**
  - Full live pipeline verification: Client $\rightarrow$ Express Gateway $\rightarrow$ FastAPI ML Service $\rightarrow$ Frozen ML Artifacts $\rightarrow$ Response.
  - Verified request ID and model version survival across all tiers.
  - Established initial latency baselines: Donor inference (~125-165ms E2E), Demand forecasting (~35-50ms E2E).

---

## [0.3.2] - Phase 2.2 Donor Model Optimization & Rigorous Audit

### Added
- **Donor ID Duplication Audit:** Audited all 748 records; confirmed 748 unique donor entities randomly sampled from the Hsin-Chu City center database.
- **Identical Feature-Group Collision Audit:** Analyzed discrete RFM collisions (502 unique feature vectors, 69 shared groups, 31 conflicting-target groups); verified that collisions stem from unobserved behavioral factors (aleatoric uncertainty) rather than data corruption.
- **5-Fold Stratified Cross-Validation:** Built in-fold preprocessing pipelines strictly isolating validation folds; benchmarked CV F1, ROC-AUC, and PR-AUC.
- **Controlled Feature Ablation:** Evaluated 4 feature sets (Raw 4, Baseline 8, Reduced 5, Extended 11); confirmed that extended derived features did not improve cross-validation stability over the validated baseline set.
- **Threshold Optimization:** Calibrated decision threshold on CV out-of-fold probability distributions ($T = 0.45$) for blood bank outreach targets ($\ge 70\%$ recall).
- **Bootstrap 95% Confidence Intervals:** Computed 3,000 bootstrap draws on the test set for Precision, Recall, F1, and ROC-AUC.
- **Group-Aware Robustness Analysis:** Compared standard StratifiedKFold against GroupKFold across identical feature vectors.
- **Frozen Versioned Artifact:** Exported self-contained candidate `models/saved/donor_return_random_forest_v2.joblib` (Version `2.0.0`, Threshold `0.45`).

---

## [0.3.1] - Phase 2.1 ML Audit, Leakage Verification & Reproducibility Hardening

### Audited & Fixed
- **Donor Preprocessing Leakage Fixed:** Removed global z-score calculation from `engineer_donor_features.py`; relocated `StandardScaler` to `train_donor_models.py` fitted strictly on `X_train` ($N=522$).
- **Artifact Self-Containment Hardened:** Preprocessing scalers, input feature schemas, random seeds, and version tags bundled directly inside serialized `.joblib` model artifacts.
- **Forecast Multi-Horizon Alignment Corrected:** Fixed multi-horizon evaluation slicing in `train_demand_models.py` to enforce calendar-aligned date masks across all 128 time-series for 1d, 7d, 14d, and 30d evaluation windows.
- **Duplicate Donor Vector Analysis Completed:** Audited 315 duplicate feature rows (502 unique vectors, 31 conflicting-target groups) resulting from discrete integer RFM discretization; confirmed retention as genuine distinct donor interactions.
- **Test Suite Expanded:** Added 8 new hardening and reproducibility tests to `tests/test_ml_models.py` (29/29 tests passing across repository with 0 warnings).
- **Comprehensive Audit Report Created:** Published `docs/ml/phase-2.1-audit-report.md`.

---

## [0.3.0] - Phase 2 ML Model Development & Benchmarking

### Added
- Donor Return Propensity Model Pipeline (`scripts/train_donor_models.py`) evaluating Logistic Regression (Baseline), Random Forest Classifier, and XGBoost Classifier on stratified splits.
- Validated Production Candidate `donor_return_random_forest_v1` (Validation AUC: 0.7405, Test Recall: 74.07%, Test ROC-AUC: 0.7450).
- Donor model explainability engine reporting feature importances (`donation_regularity`: 25.11%, `recency`: 30.72%) and logistic regression odds coefficients.
- Blood Demand Forecasting Pipeline (`scripts/train_demand_models.py`) evaluating 7-day Moving Average (Baseline), 14-day Moving Average (Baseline), Exponential Smoothing, and Lagged-Feature XGBoost Regressor on chronological splits.
- Validated Production Candidate `demand_forecast_xgboost_v1` (Test MAE: 1.4016 units, RMSE: 2.3579 units, 10.38% error reduction over baseline).
- Multi-horizon forecast evaluation across 1-day (MAE 1.1578), 7-day (MAE 1.4022), 14-day (MAE 1.3411), and 30-day (MAE 1.4034) horizons.
- High-resolution evaluation visualizations generated in `evaluation/`: `actual_vs_predicted_demand.png`, `forecast_horizon_comparison.png`, `residual_error_analysis.png`, `model_comparison_metrics.png`, `demand_trend_decomposition.png`.
- Full Machine Learning Model Cards (`ML_MODEL_CARD.md`) and in-depth reports (`docs/ml/donor-model-report.md`, `docs/ml/forecast-model-report.md`, `docs/ml/experiment-log.md`).
- Experiment tracking registries (`experiments/donor_experiments.json`, `experiments/forecast_experiments.json`) and serialized model bundles in `models/saved/`.
- Comprehensive Phase 2 test suite (`tests/test_ml_models.py`) with 11 test cases (25/25 tests passing across entire repository).

---

## [0.2.0] - Phase 1 Data Engineering & Data Pipeline

### Added
- Official UCI Blood Transfusion Service Center dataset ingestion module (`scripts/ingest_uci.py`) with raw SHA-256 fingerprinting.
- Donor feature engineering module (`scripts/engineer_donor_features.py`) with RFM transformations, domain ratios (`donation_regularity`, `recency_to_time_ratio`), log features, and Z-score standardization.
- Deterministic synthetic operational data generator (`scripts/generate_synthetic_data.py`) creating multi-facility demand time series, inventory batches with shelf life, emergency triage tickets, and synthetic donor registers.
- Chronological time-series split utility (`scripts/split_demand_data.py`) with strict temporal partitioning (Train: 2024-01-01 to 2025-06-30, Val: 2025-07-01 to 2025-09-30, Test: 2025-10-01 to 2025-12-31) and non-overlapping date integrity checks.
- Reusable automated Data Validation Engine (`scripts/validate_data.py`) producing structured JSON diagnostic reports across all datasets.
- Master data pipeline orchestrator (`scripts/run_pipeline.py`) generating consolidated quality report (`data/data_quality_report.json`).
- Complete documentation: `DATA_DICTIONARY.md`, `DATA_GENERATION.md`, updated `DATA_SOURCES.md`.
- Comprehensive 14-test suite (`tests/test_data_pipeline.py`) validating ingestion, schema, ranges, dates, expiry, quantities, reproducibility, and referential consistency (14/14 tests passing).

---

## [0.1.0] - Phase 0 Foundation & Architecture Baseline

### Added
- Comprehensive repository audit and technology stack discovery.
- Target system architecture specification (`ARCHITECTURE.md`).
- Setup and environment configuration guide (`SETUP.md`).
- Data sources and domain boundaries specification (`DATA_SOURCES.md`).
- Detailed architecture sub-documents:
  - `docs/architecture/system-overview.md`
  - `docs/architecture/agent-architecture.md`
  - `docs/architecture/data-flow.md`
- Scaffolding of target project directory structure with `.gitignore` protection.
- Multi-agent contract definitions (Orchestrator, Inventory, Forecasting, Donor, Emergency, Feedback).
- Explicit policy parameter design for Inventory Safety Thresholds with mandatory prototype demonstration labeling (non-clinical/non-statutory disclaimer).
- MongoDB schema blueprints for 11 core operational and AI audit collections.
- API design contracts for Node.js backend and Python FastAPI ML service.
- Human-in-the-loop review and feedback lifecycle design.
- Graceful degradation, zero-hallucination, and observability tracing standards.

### Audited & Verified
- Node.js environment: v24.20.0
- npm package manager: 11.19.0
- Python runtime: Python 3.12 / 3.13 / 3.14 (3.12 recommended for scientific wheels)
- Git version: 2.53.0
