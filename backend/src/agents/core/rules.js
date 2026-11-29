/**
 * Phase 4 — Agent Safety Rules & Threshold Definitions
 *
 * All rules are deterministic, hard-coded constraints.
 * These are evaluated BEFORE and AFTER any ML inference.
 * They cannot be overridden by agent reasoning.
 */

// ─── Inventory Thresholds ──────────────────────────────────────────────────
const INVENTORY_RULES = {
  CRITICAL_UNITS_THRESHOLD: 5,      // units <= this → CRITICAL replenishment
  LOW_UNITS_THRESHOLD: 15,          // units <= this → HIGH replenishment
  MODERATE_UNITS_THRESHOLD: 30,     // units <= this → MEDIUM monitoring
  EXPIRY_CRITICAL_DAYS: 2,          // days until expiry <= this → CRITICAL mitigation
  EXPIRY_WARNING_DAYS: 5,           // days until expiry <= this → HIGH mitigation
};

// ─── Demand Forecast Thresholds ────────────────────────────────────────────
const DEMAND_RULES = {
  HIGH_DEMAND_MULTIPLIER: 1.5,      // forecast >= current_stock * multiplier → HIGH alert
  CRITICAL_DEMAND_MULTIPLIER: 2.0,  // forecast >= current_stock * multiplier → CRITICAL alert
  LOW_STOCK_DAYS_COVER: 3,          // stock days of cover <= this → HIGH alert
};

// ─── Donor Return Thresholds ───────────────────────────────────────────────
const DONOR_RULES = {
  HIGH_PROPENSITY_THRESHOLD: 0.70,  // return_probability >= this → HIGH mobilization priority
  MEDIUM_PROPENSITY_THRESHOLD: 0.45, // return_probability >= this → MEDIUM mobilization priority
  // Model threshold (Phase 2.2 frozen value)
  MODEL_DECISION_THRESHOLD: 0.45,
};

// ─── Emergency Triage Rules ────────────────────────────────────────────────
const EMERGENCY_RULES = {
  CRITICAL_URGENCY_LEVELS: ['CRITICAL', 'STAT', 'IMMEDIATE'],
  HIGH_URGENCY_LEVELS: ['HIGH', 'URGENT'],
  MEDIUM_URGENCY_LEVELS: ['MEDIUM', 'ROUTINE'],
  MAX_UNITS_AUTO_ADVISORY: 0, // agents NEVER autonomously allocate; always 0 auto-order
};

// ─── Safety Invariants ─────────────────────────────────────────────────────
const SAFETY_INVARIANTS = {
  // Donor model predicts return propensity ONLY — never medical eligibility
  DONOR_SAFETY_DISCLAIMER: [
    'This prediction reflects behavioral return propensity only.',
    'It does NOT determine medical eligibility, clinical suitability, or blood compatibility.',
    'All donor outreach decisions require human review and clinical screening.',
  ].join(' '),

  // Emergency agent never acts autonomously
  EMERGENCY_AUTONOMY_DISCLAIMER: [
    'This is an advisory recommendation only.',
    'The agent has NOT ordered blood, transferred blood, contacted donors, or approved any clinical action.',
    'All emergency allocation decisions require immediate human authorization.',
  ].join(' '),

  // All consequential recommendations require human review
  CONSEQUENTIAL_TYPES: [
    'EMERGENCY_ALLOCATION',
    'DONOR_MOBILIZATION',
    'INVENTORY_REPLENISHMENT',
    'EXPIRY_MITIGATION',
  ],
};

// ─── Rule Evaluators ──────────────────────────────────────────────────────

/**
 * Evaluate inventory item against safety thresholds.
 * @param {object} item - { blood_group, component, units_available, expiry_date, ... }
 * @returns {object} { rule_id, triggered, priority, reason }[]
 */
function evaluateInventoryItem(item) {
  const results = [];
  const { units_available, expiry_date, blood_group, component } = item;
  const label = `${blood_group} / ${component}`;

  // Units threshold rules
  if (units_available <= INVENTORY_RULES.CRITICAL_UNITS_THRESHOLD) {
    results.push({
      rule_id: 'INV-001',
      triggered: true,
      priority: 'CRITICAL',
      reason: `${label}: Only ${units_available} unit(s) available — critically low (threshold: ${INVENTORY_RULES.CRITICAL_UNITS_THRESHOLD}).`,
    });
  } else if (units_available <= INVENTORY_RULES.LOW_UNITS_THRESHOLD) {
    results.push({
      rule_id: 'INV-002',
      triggered: true,
      priority: 'HIGH',
      reason: `${label}: ${units_available} unit(s) available — below low threshold (${INVENTORY_RULES.LOW_UNITS_THRESHOLD}).`,
    });
  } else if (units_available <= INVENTORY_RULES.MODERATE_UNITS_THRESHOLD) {
    results.push({
      rule_id: 'INV-003',
      triggered: true,
      priority: 'MEDIUM',
      reason: `${label}: ${units_available} unit(s) — approaching moderate threshold (${INVENTORY_RULES.MODERATE_UNITS_THRESHOLD}).`,
    });
  }

  // Expiry rules
  if (expiry_date) {
    const daysUntilExpiry = Math.ceil(
      (new Date(expiry_date) - new Date()) / (1000 * 60 * 60 * 24)
    );
    if (daysUntilExpiry <= INVENTORY_RULES.EXPIRY_CRITICAL_DAYS) {
      results.push({
        rule_id: 'INV-004',
        triggered: true,
        priority: 'CRITICAL',
        reason: `${label}: ${units_available} unit(s) expire in ${daysUntilExpiry} day(s) — immediate mitigation required.`,
      });
    } else if (daysUntilExpiry <= INVENTORY_RULES.EXPIRY_WARNING_DAYS) {
      results.push({
        rule_id: 'INV-005',
        triggered: true,
        priority: 'HIGH',
        reason: `${label}: ${units_available} unit(s) expire in ${daysUntilExpiry} day(s) — mitigation advised.`,
      });
    }
  }

  return results;
}

/**
 * Evaluate emergency request against triage rules.
 * @param {object} req - { urgency, blood_group, component, units_required, ... }
 * @returns {object} { rule_id, priority, reason }
 */
function evaluateEmergencyRequest(req) {
  const { urgency, blood_group, component, units_required } = req;
  const label = `${blood_group} / ${component}`;

  if (EMERGENCY_RULES.CRITICAL_URGENCY_LEVELS.includes((urgency || '').toUpperCase())) {
    return {
      rule_id: 'EMG-001',
      priority: 'CRITICAL',
      reason: `Emergency request for ${units_required} unit(s) of ${label} — urgency level: ${urgency}. Immediate human authorization required.`,
    };
  }
  if (EMERGENCY_RULES.HIGH_URGENCY_LEVELS.includes((urgency || '').toUpperCase())) {
    return {
      rule_id: 'EMG-002',
      priority: 'HIGH',
      reason: `Urgent request for ${units_required} unit(s) of ${label} — urgency level: ${urgency}. Human review required promptly.`,
    };
  }
  return {
    rule_id: 'EMG-003',
    priority: 'MEDIUM',
    reason: `Routine request for ${units_required} unit(s) of ${label} — urgency level: ${urgency || 'MEDIUM'}.`,
  };
}

/**
 * Evaluate donor return probability against donor rules.
 * @param {number} probability - 0.0 to 1.0
 * @returns {object} { rule_id, priority, mobilization_recommended, reason }
 */
function evaluateDonorPropensity(probability) {
  if (probability >= DONOR_RULES.HIGH_PROPENSITY_THRESHOLD) {
    return {
      rule_id: 'DNR-001',
      priority: 'HIGH',
      mobilization_recommended: true,
      reason: `High return propensity (${(probability * 100).toFixed(1)}%) — prioritize for outreach (threshold: ${(DONOR_RULES.HIGH_PROPENSITY_THRESHOLD * 100).toFixed(0)}%).`,
    };
  }
  if (probability >= DONOR_RULES.MEDIUM_PROPENSITY_THRESHOLD) {
    return {
      rule_id: 'DNR-002',
      priority: 'MEDIUM',
      mobilization_recommended: true,
      reason: `Moderate return propensity (${(probability * 100).toFixed(1)}%) — consider for standard outreach.`,
    };
  }
  return {
    rule_id: 'DNR-003',
    priority: 'LOW',
    mobilization_recommended: false,
    reason: `Low return propensity (${(probability * 100).toFixed(1)}%) — not prioritized for immediate outreach.`,
  };
}

/**
 * Enforce that consequential recommendation types always have human_review_required=true.
 * This is a hard invariant that cannot be overridden.
 * @param {string} type - Recommendation type
 * @returns {boolean}
 */
function requiresHumanReview(type) {
  return SAFETY_INVARIANTS.CONSEQUENTIAL_TYPES.includes(type) || true; // always true in Phase 4
}

module.exports = {
  INVENTORY_RULES,
  DEMAND_RULES,
  DONOR_RULES,
  EMERGENCY_RULES,
  SAFETY_INVARIANTS,
  evaluateInventoryItem,
  evaluateEmergencyRequest,
  evaluateDonorPropensity,
  requiresHumanReview,
};
