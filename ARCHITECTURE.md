# LIFELINK AI — SYSTEM ARCHITECTURE & ENGINEERING FOUNDATION

> **Tagline:** *"Predicting Demand. Optimizing Supply. Saving Lives."*  
> **Status:** Phase 0 Baseline Design  
> **Version:** 0.1.0  

---

## 1. System Overview & Core Principles

LIFELINK AI is an AI-powered blood supply intelligence and emergency response platform designed to bridge the critical gap between blood demand forecasting, real-time inventory management, donor mobilization, and rapid emergency dispatch.

### Core Architectural Principle
```
+---------------+      +------------------+      +-----------------+
|   ML MODEL    | ---> |     AI AGENT     | ---> |   RULE ENGINE   |
| (Prediction)  |      |  (Orchestration, |      |  (Deterministic |
+---------------+      |   Explanation)   |      |  Safety Limits) |
                       +------------------+      +-----------------+
                                                          |
                                                          v
+---------------+      +------------------+      +-----------------+
|   DATABASE    | <--- |   OPERATIONAL    | <--- | HUMAN REVIEWER  |
| (Persistence) |      |      STATE       |      | (Final Decision)|
+---------------+      +------------------+      +-----------------+
```

> **Healthcare Safety Invariant:**  
> The AI must **NEVER** independently make unreviewed, consequential healthcare or dispatch decisions. Machine learning outputs and agent reasoning serve as high-precision advisory intelligence. Consequential recommendations require deterministic safety gating and authorized human review.

---

## 2. High-Level Multi-Tier Architecture

The system is structured as a decoupled, micro-service-ready architecture:

```
+-------------------------------------------------------------+
|                        FRONTEND                             |
|          React (v18+) + Vite + TypeScript + TailwindCSS      |
|             (Role-Based Dashboards & Visualizations)        |
+-------------------------------------------------------------+
                              |
                              | HTTPS / REST / WebSockets
                              v
+-------------------------------------------------------------+
|                     BACKEND SERVICE                         |
|                   Node.js + Express (TS)                    |
|  - Authentication & RBAC (JWT, bcrypt)                      |
|  - Operational Business Logic & Emergency Dispatch State   |
|  - Human Review & Feedback Lifecycle Management             |
|  - Audit Logging & Tracing Ingress                          |
+-------------------------------------------------------------+
               |                               |
               | Mongoose / Native Driver      | Internal HTTP / REST
               v                               v
+-------------------------------+ +---------------------------+
|      DATABASE SERVICE         | |     ML / AI SERVICE       |
|          MongoDB              | |     Python + FastAPI      |
|  - users, blood_banks, donors | |  - Feature Preprocessing  |
|  - inventory, demand          | |  - ML Training/Inference  |
|  - emergency_requests         | |  - Multi-Agent System     |
|  - predictions, logs, feedback| |  - Explainability Engine  |
+-------------------------------+ +---------------------------+
```

---

## 3. Multi-Agent System Architecture

The multi-agent intelligence layer coordinates specialist agents under a central Orchestrator. Every agent adheres to a strict contract of inputs, outputs, deterministic bounds, and fallback behaviors.

| Agent | Purpose | Primary Inputs | Primary Outputs | Models / Rules Applied | Failure Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Orchestrator Agent** | Coordinates multi-agent workflows, dispatches sub-tasks, synthesizes recommendations, tracks execution latency and trace IDs. | User request context, trigger events, operational state. | Unified recommendation payload, structured explanations, audit trace. | Rule-based workflow graph; zero synthetic hallucination. | Returns structured error `ORCHESTRATION_FAILED` with sub-agent diagnostic breakdown. |
| **2. Inventory Intelligence Agent** | Analyzes stock levels, expiration risks (FIFO/FEFO), configurable safety thresholds, and cross-bank balance. | Current stock per blood group, component shelf life, reservation queues, facility policy parameters. | Shortage/surplus alerts, transfer suggestions, shelf-life risk indices. | Deterministic FEFO rules, configurable facility safety buffer policies (default prototype rule: 3-day buffer, labelled as a demonstration heuristic, not a clinical/government standard). | Fallback to purely deterministic threshold checks (`CRITICAL_LOW`, `ADEQUATE`). |
| **3. Demand Forecasting Agent** | Predicts short-term (1-7 day) and medium-term (14-30 day) blood unit demand per blood group. | Historical consumption time series, calendar features, day-of-week, seasonal flags. | Predicted demand intervals (point estimate + prediction bounds), trend flags. | Time-series ML model (Moving Average baseline, Exp Smoothing, XGBoost lag features). | Returns `FORECAST_UNAVAILABLE` with historical 7-day trailing average fallback indicator. |
| **4. Donor Recommendation Agent** | Identifies, filters, and ranks eligible donors for outreach campaigns or urgent shortages. | Donor registry, donation history, geocoding/distance, blood compatibility table. | Ranked donor list, eligibility audit flags, personalized outreach message draft. | **Step 1:** Deterministic eligibility rules (e.g., interval >= 56 days for whole blood).<br>**Step 2:** ML Return-Propensity model ranking. | Exclude all unconfirmed donors; fallback to basic deterministic ABO/Rh compatibility sort. |
| **5. Emergency Response Agent** | Computes emergency fulfillment plans during critical shortages or life-threatening requests. | Emergency blood request (patient ABO/Rh, units, urgency, hospital location), live inventory. | Optimal allocation plan (internal stock + cross-bank transfer + donor mobilization recommendation). | Deterministic ABO/Rh transfusion compatibility matrix, proximity optimization. | Generates conservative fallback allocation; flags `CRITICAL_URGENCY_REQUIRES_HUMAN_OVERRIDE`. |
| **6. Feedback / Evaluation Agent** | Ingests human reviewer decisions (Approve, Reject, Modify), scores agent accuracy, and aggregates quality metrics. | Human review verdicts, modification deltas, real-world fulfillment outcomes. | Drift metrics, accuracy reports, flagged samples for periodic offline retraining. | Statistical scoring, loss calculation, data drift metrics (KS-test / PSI). | Logs unparsed feedback to dead-letter queue; alerts administrator. |

---

## 4. Target Database Schema (MongoDB)

All operational and analytical entities are persisted across structured MongoDB collections with rigorous indexing and field-level security:

```
                  +---------------+
                  |     users     |
                  +---------------+
                          |
              +-----------+-----------+
              |                       |
              v                       v
      +---------------+       +---------------+
      |  blood_banks  |       |    donors     |
      +---------------+       +---------------+
              |                       |
      +-------+-------+               |
      |               |               |
      v               v               |
+-----------+   +-----------+         |
| inventory |   |  demand   |         |
+-----------+   +-----------+         |
      |               |               |
      +-------+-------+               |
              |                       |
              v                       v
      +---------------------------------+
      |        emergency_requests       |
      +---------------------------------+
                      |
                      v
      +---------------------------------+
      |   predictions / recommendations |
      +---------------------------------+
                      |
              +-------+-------+
              |               |
              v               v
      +---------------+ +---------------+
      |  agent_logs   | |   feedback    |
      +---------------+ +---------------+
```

### Collection Specifications:
1. **`users`**: System identities (Admin, Blood Bank Staff, Hospital Personnel, Donors, Medical Reviewers). Fields: `email`, `password_hash`, `role`, `first_name`, `last_name`, `organization_id`, `status`, `created_at`.
2. **`blood_banks`**: Registered facilities. Fields: `name`, `license_number`, `location` (GeoJSON Point), `address`, `contact_phone`, `operating_hours`, `capacity_units`.
3. **`donors`**: Registered donors. Fields: `user_id`, `blood_group` (A+, A-, B+, B-, AB+, AB-, O+, O-), `last_donation_date`, `total_donations`, `total_volume_ml`, `eligibility_status`, `contact_preference`, `location`.
4. **`inventory`**: Real-time batch-level blood units. Fields: `blood_bank_id`, `blood_group`, `component_type` (Whole Blood, PRBC, Platelets, FFP), `units_available`, `units_reserved`, `collection_date`, `expiry_date`, `batch_number`, `status` (Available, Reserved, Expired, Quarantined).
5. **`demand`**: Historical and logged operational demand transactions. Fields: `blood_bank_id`, `hospital_id`, `blood_group`, `units_requested`, `fulfilled_units`, `request_timestamp`, `urgency_level`.
6. **`emergency_requests`**: Time-critical emergency tickets. Fields: `ticket_id`, `requesting_hospital_id`, `patient_blood_group`, `units_required`, `status` (Pending, Evaluating, Recommended, Approved, Dispatched, Fulfilled, Cancelled), `urgency` (Normal, Urgent, Stat/Life-Threatening), `assigned_blood_banks`, `created_at`.
7. **`predictions`**: Persisted ML inference results. Fields: `prediction_id`, `model_type` (DemandForecast, DonorReturn), `model_version`, `target_entity_id`, `features_snapshot`, `predicted_value`, `confidence_interval`, `generated_at`.
8. **`recommendations`**: AI Agent action plans awaiting review. Fields: `recommendation_id`, `request_id`, `agent_run_id`, `type` (InventoryTransfer, EmergencyAllocation, DonorCampaign), `action_payload`, `explanation_summary`, `review_status` (Pending, Approved, Modified, Rejected), `reviewer_id`, `reviewed_at`.
9. **`agent_logs`**: Full audit trace of agent reasoning. Fields: `agent_run_id`, `request_id`, `agent_name`, `input_payload`, `output_payload`, `latency_ms`, `status` (Success, Error), `error_details`, `timestamp`.
10. **`feedback`**: Human review annotations and operational outcomes. Fields: `feedback_id`, `recommendation_id`, `reviewer_id`, `action_taken`, `modifications_applied`, `rejection_reason`, `operational_outcome_score`, `created_at`.
11. **`model_versions`**: Registry of trained ML models. Fields: `model_name`, `version_tag`, `artifact_uri`, `metrics` (MAE, RMSE, F1, AUC), `training_data_hash`, `trained_at`, `is_active_production`.

---

## 5. Target Data & ML Architecture

### A. Donor Return Prediction Pipeline
- **Dataset:** UCI Blood Transfusion Service Center Dataset (features: Recency, Frequency, Monetary/Volume, Time).
- **Task:** Binary classification estimating probability of a donor returning for subsequent donation.
- **Baseline:** Logistic Regression with standardized features.
- **Advanced Candidates:** Random Forest Classifier, XGBoost Classifier.
- **Target Metrics:** Precision, Recall (prioritizing recall for outreach without excessive donor fatigue), F1-Score, ROC-AUC. Supplementary: Accuracy.

### B. Demand Forecasting Pipeline
- **Dataset:** Operational Demand Data (Structured Synthetic Operational Data covering seasonal patterns, weekly cycles, blood-group distribution, emergency spikes, and shelf-life expiration dynamics).
- **Task:** Multi-horizon time-series regression predicting unit demand per blood group across daily intervals.
- **Baseline:** Rolling Moving Average (7-day / 14-day).
- **Advanced Candidates:** Exponential Smoothing (Holt-Winters), XGBoost with Lag/Rolling features, Facebook Prophet (if seasonal variance requires additive decomposition).
- **Split Strategy:** Strict **Chronological Time-Series Split** (Train $\rightarrow$ Validation $\rightarrow$ Test). *No random shuffling allowed.*
- **Target Metrics:** Mean Absolute Error (MAE), Root Mean Squared Error (RMSE), Mean Absolute Percentage Error (MAPE).

---

## 6. Human-In-The-Loop (HITL) & Feedback Architecture

```
[Operational Event / Emergency Request]
                  |
                  v
       [AI Agent Orchestration]
                  |
                  v
     [Candidate Recommendation]
                  |
                  v
    +---------------------------+
    |    HUMAN REVIEW PORTAL    |
    | (Medical / Staff Reviewer)|
    +---------------------------+
         /         |         \
        /          |          \
   [APPROVE]   [MODIFY]    [REJECT]
        \          |          /
         \         |         /
          v        v        v
    +---------------------------+
    | Operational Action Executed|
    +---------------------------+
                  |
                  v
    +---------------------------+
    |   Feedback Event Logged   |
    +---------------------------+
                  |
                  v
    +---------------------------+
    | Curated Offline Evaluation| (Periodic drift analysis & candidate retraining)
    +---------------------------+
```

- **Invariant:** Feedback events are logged to the `feedback` collection for offline validation and governed retraining runs. Feedback never directly mutates weights of active production models at runtime.

---

## 7. Observability, Security & Failure Strategy

### Observability Standards
Every inbound operation generates an end-to-end trace context:
- `x-request-id`: Client-to-Backend tracing identifier.
- `agent_run_id`: Unique invocation ID across Python agent execution graphs.
- Latency, token usage (if LLM agents used), model inference duration, and error codes are captured in `agent_logs`.

### Security Foundation
- **Authentication:** Stateless JWT with short-lived access tokens (15-60m) and secure refresh tokens.
- **Password Hashing:** `bcrypt` with work factor $\ge 10$.
- **Role-Based Access Control (RBAC):** Middleware checks for `ADMIN`, `BLOOD_BANK`, `HOSPITAL`, `DONOR`, `REVIEWER`.
- **Data Protection:** Personally Identifiable Information (PII) of donors (names, phones, physical addresses) masked in general API outputs and isolated from analytical payloads.

### Failure Strategy
- **Degraded Graceful Mode:** If the ML service is unreachable, return `MODEL_UNAVAILABLE` along with deterministic historical fallback approximations.
- **Zero Hallucination Guarantee:** If agent reasoning or model confidence falls below defined thresholds, flag recommendation as `INSUFFICIENT_CONFIDENCE_REQUIRES_MANUAL_TRIAGE`.

---

## 8. Proposed External Integrations (Future Scope)

The following services represent **Proposed Future Integrations** and are not claimed as active pre-existing connections:
1. **e-RaktKosh / National Blood Portals:** Decision-support and sync layer.
2. **Geocoding & Maps APIs (Mapbox / Google Maps / OSRM):** Accurate transit duration estimation for blood transport.
3. **Notification Gateways (Twilio / Firebase / SendGrid):** Automated donor mobilization alerts post-human-approval.
