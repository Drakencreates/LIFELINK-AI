# LIFELINK AI — SYNTHETIC DATA GENERATION METHODOLOGY

> **Notice:** All data generated within `data/synthetic/` constitutes **SYNTHETIC OPERATIONAL DATA** engineered solely for architecture validation, pipeline testing, and prototype demonstration. It does not represent real hospital operational data or patient health records.

---

## 1. Generator Architecture & Deterministic Seed

The synthetic data generation suite is implemented in [`scripts/generate_synthetic_data.py`](file:///C:/Users/abhin/Desktop/LifeLink_ai_final/scripts/generate_synthetic_data.py).

- **Master Random Seed:** `RANDOM_SEED = 42` (seeded in `numpy.random`).
- **Reproducibility Guarantee:** Any execution with seed 42 generates mathematically identical datasets.
- **Output Artifacts:**
  - `data/synthetic/demand.csv`
  - `data/synthetic/inventory.csv`
  - `data/synthetic/emergency_requests.csv`
  - `data/synthetic/donors.csv`
  - `data/synthetic/metadata.json`

---

## 2. Statistical Distributions & Domain Assumptions

### A. ABO/Rh Demographic Prevalence Distribution
Blood groups are distributed according to verified clinical population demographic proportions:
- **O+**: 38.0%
- **A+**: 28.0%
- **B+**: 22.0%
- **AB+**: 6.0%
- **O-**: 2.5% (Universal red cell donor, high demand / scarce supply)
- **A-**: 1.5%
- **B-**: 1.5%
- **AB-**: 0.5% (Rarest blood group)

### B. Component Shelf-Life & Dynamics
- **Platelets:** 5-day shelf life. Highly perishable; susceptible to sudden stock depletion.
- **Whole Blood:** 35-day shelf life.
- **Packed Red Blood Cells (PRBC):** 42-day shelf life.
- **Fresh Frozen Plasma (FFP):** 365-day shelf life.

---

## 3. Temporal Patterns & Stochastic Processes

### A. Demand Time-Series Simulation
- **Day-of-Week Variation:**
  - Tuesdays & Thursdays: $\times 1.25$ factor (peak scheduled elective surgical procedures).
  - Weekends (Saturday & Sunday): $\times 0.80$ factor for routine demand, with elevated trauma share.
- **Seasonal Epidemiological Surges:**
  - Months 7, 8, 9 (July–September): $\times 1.60$ multiplier on **Platelets** simulating vector-borne disease outbreaks (e.g. Dengue/Chikungunya thrombocytopenia).
- **Holiday Fluctuations:**
  - Late December: $\times 0.85$ factor due to reduced elective surgery schedules.
- **Trauma & Emergency Shock Spikes:**
  - 2% Bernoulli trial per facility/day triggering a Poisson-distributed shock surge ($\lambda = 12$ units), generating corresponding emergency requests.

### B. Inventory Expiration Distribution
- Inventory batches are populated across active blood banks.
- Collection dates are uniformly distributed within each component's shelf life, guaranteeing that a subset of units is near expiry ($\le 3$ days remaining) to test FEFO (First-Expiring-First-Out) scheduling agents.

---

## 4. Known Synthetic Limitations

1. **Non-Clinical:** Simulated demand reflects mathematical patterns, not real epidemiological logs.
2. **Simplified Regional Topography:** Geographic coordinates use bounded synthetic jitter around 4 regional hubs.
3. **Synthetic Donor Eligibility:** Donor eligibility rules in synthetic datasets are heuristic approximations for demonstration and must not be used for actual clinical triage.
