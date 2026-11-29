# System Overview Architecture

## 1. Architectural Layers

LIFELINK AI decouples user interaction, transaction processing, analytical computation, and persistent storage into four distinct tiers:

```
[ Tier 1: Client Application ]
  - React 18+ (Vite, TypeScript, TailwindCSS, Lucide Icons, Recharts)
  - Role-specific UI views: Admin, Blood Bank Staff, Hospital Coordinator, Reviewer, Donor

                | (HTTPS REST / JSON, JWT Auth Bearer)
                v

[ Tier 2: Business Logic & API Gateway (Node.js / Express) ]
  - Authentication (bcrypt password hashing, JWT issue & verify)
  - Role-Based Access Control (RBAC) middleware
  - Operational CRUD (Inventory, Emergency Requests, User Management)
  - Human-in-the-Loop Review Gating & Feedback Dispatcher
  - Audit Logger & Request-ID Trace Context Generator

                |                                  |
                | (Mongoose / MongoDB Wire)        | (Internal REST / JSON)
                v                                  v

[ Tier 3: Operational Database ]   [ Tier 4: ML & Agent Intelligence (Python / FastAPI) ]
  - MongoDB 6.x / 7.x                - Model Serving (Scikit-Learn, XGBoost, Prophet)
  - 11 Target Collections            - Feature Preprocessing & Standardization
  - Compound Indexes & TTL           - Multi-Agent System (Orchestrator, Inventory,
                                        Forecasting, Donor, Emergency, Feedback)
                                     - Explainability & Reasoning Engine
```

## 2. Interaction Model
- Node.js acts as the Single Source of Truth for operational state and access control.
- Python FastAPI handles all compute-intensive ML predictions, statistical transformations, and multi-agent coordination.
- Node.js invokes Python endpoints synchronously for interactive requests (e.g. emergency triage recommendation) and asynchronously for scheduled batch predictions.
