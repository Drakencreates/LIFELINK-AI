# Data Flow & Lifecycle Architecture

## 1. End-to-End Emergency Request Flow

```
[Hospital Staff]
       |
       | 1. POST /api/emergency/request (Patient ABO/Rh, Units, Urgency)
       v
[Node.js Backend]
       |
       | 2. Validates JWT & Request Body -> Saves request (status: PENDING)
       | 3. POST /ml/orchestrate (payload + trace_id)
       v
[Python FastAPI / Orchestrator Agent]
       |
       +---> [Inventory Agent] -> Query local & network stock (FEFO)
       +---> [Emergency Agent] -> Evaluate ABO/Rh compatibility & transit routes
       +---> [Donor Agent]     -> Check eligible nearby donors if deficit predicted
       |
       | 4. Synthesizes Action Plan + Explainable Rationale
       v
[Node.js Backend]
       |
       | 5. Persists Recommendation in MongoDB (status: PENDING_REVIEW)
       | 6. Notifies Reviewer Dashboard via WebSocket / Polling
       v
[Human Reviewer (Medical / Blood Bank Officer)]
       |
       | 7. Reviews Allocation Plan -> [ APPROVE / MODIFY / REJECT ]
       | 8. POST /api/recommendation/review
       v
[Node.js Backend]
       |
       | 9. Updates Request status (APPROVED / DISPATCHED)
       | 10. Dispatches operational actions (inventory deduction, notification queue)
       | 11. Emits Feedback Event -> MongoDB `feedback`
       v
[Python Feedback & Evaluation Agent]
       |
       | 12. Updates drift metrics & audit analytics
```

---

## 2. Observability & Context Propagation

Every inter-service transaction carries structured telemetry:

```
HTTP Headers:
  x-request-id: <uuid-v4>
  x-correlation-id: <uuid-v4>
  x-user-id: <mongodb-object-id>
  x-user-role: <role-string>

Internal Telemetry Payload:
  {
    "request_id": "req-98f2-...",
    "agent_run_id": "agent-run-110a-...",
    "agent_name": "EmergencyResponseAgent",
    "timestamp_in": "2026-09-23T14:40:00.000Z",
    "latency_ms": 142,
    "model_version": "v1.0.0-xgb",
    "status": "SUCCESS",
    "error_code": null
  }
```
