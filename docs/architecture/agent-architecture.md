# Multi-Agent System Architecture

## 1. Agent Network Topology

The LIFELINK AI multi-agent architecture operates on a coordinator-specialist paradigm:

```
                      +-----------------------------+
                      |     ORCHESTRATOR AGENT      |
                      | (Workflow Coordination &    |
                      |  Trace Context Propagation) |
                      +-----------------------------+
                                     |
         +-----------------+---------+---------+-----------------+
         |                 |                   |                 |
         v                 v                   v                 v
+-----------------+ +-----------------+ +-----------------+ +-----------------+
| INVENTORY AGENT | | FORECAST AGENT  | |   DONOR AGENT   | | EMERGENCY AGENT |
| (FEFO / Shelf-  | | (Time Series ML | | (Rules + Return | | (Compatibility  |
|  Life Tracking) | |  Point/Interval)| |  Propensity ML) | |  Optimization)  |
+-----------------+ +-----------------+ +-----------------+ +-----------------+
         |                 |                   |                 |
         +-----------------+---------+---------+-----------------+
                                     |
                                     v
                      +-----------------------------+
                      |   FEEDBACK / EVAL AGENT     |
                      | (Human-Decision Calibration |
                      |  & Drift Detection)         |
                      +-----------------------------+
```

---

## 2. Agent Contracts & Specifications

### 1. Orchestrator Agent
- **Purpose:** Entry point for composite intelligence tasks. Decomposes tasks into sub-agent queries, aggregates responses, formats explainable rationale, and ensures SLA latencies.
- **Rules / Invariants:** Does not create synthetic or hallucinated model outputs. If a sub-agent fails, marks that section of the plan as unavailable and reports fallback actions.
- **Failure Behavior:** Emits `ORCHESTRATION_PARTIAL_FAILURE` or `ORCHESTRATION_ERROR` with structured diagnostic telemetry.

### 2. Inventory Intelligence Agent
- **Purpose:** Monitor real-time blood stock across ABO/Rh groups and blood components (Whole Blood, PRBC, Platelets, FFP).
- **Core Logic:** 
  - First-Expiring-First-Out (FEFO) prioritization.
  - **Configurable Safety Buffer Policy:** Evaluates stock against facility-configured policy thresholds (e.g. `safety_buffer_days`).
  - **Prototype Demonstration Rule:** The default baseline implementation uses an illustrative threshold ($Stock_{available} < 3 \times Demand_{daily\_avg} \implies CRITICAL$).
  - **Clinical / Governance Invariant:** The default 3-day safety threshold is **strictly a prototype demonstration heuristic** and must **NOT** be presented as an official clinical guideline, statutory standard, or government regulatory mandate. Actual operational deployments must allow authorized blood bank administrators to configure safety thresholds matching their local institutional SOPs.
- **Failure Behavior:** Fallbacks to raw static inventory counts without dynamic expiration weighting.

### 3. Demand Forecasting Agent
- **Purpose:** Forecast blood unit demand per blood group across daily horizons (1-day, 7-day, 14-day, 30-day).
- **Core Logic:** Chronologically validated ML models (Moving Average baseline, Exponential Smoothing, Lagged XGBoost). Produces point estimates with 95% confidence intervals.
- **Failure Behavior:** Emits `FORECAST_UNAVAILABLE` with historical trailing 7-day average fallback flag.

### 4. Donor Recommendation Agent
- **Purpose:** Filter and rank potential donors for routine replenishment or targeted critical shortage drives.
- **Two-Stage Filtering Pipeline:**
  1. **Deterministic Rule Gating:** Exclusion of ineligible donors (e.g. interval since last donation < 56 days for males / 84 days for females, medical hold flags).
  2. **ML Return-Propensity Scoring:** Scored via Return-Prediction Model (trained on RFM features) to maximize donor response probability.
- **Failure Behavior:** Strict deterministic fallback: Rank by longest time since last donation among strictly eligible donors.

### 5. Emergency Response Agent
- **Purpose:** Generate emergency fulfillment strategies during acute blood shortages or STAT hospital requests.
- **Core Logic:**
  - Evaluates local blood bank inventory.
  - Computes universal/compatible donor options (ABO/Rh compatibility matrix: e.g. O- universal for PRBC, AB+ universal for Plasma).
  - Identifies nearest sister blood banks with surplus units.
  - Recommends rapid donor mobilization if stock deficit remains.
- **Human Gating:** Outputs an **advisory plan** flagged with `REQUIRES_HUMAN_REVIEW=true`.

### 6. Feedback / Evaluation Agent
- **Purpose:** Analyze human reviewer decisions (Accept, Reject, Modify), measure recommendation acceptance rate, compute prediction drift, and curate training samples for governed model iteration.
- **Failure Behavior:** Persists raw review records to an asynchronous audit buffer.
