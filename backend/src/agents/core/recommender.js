/**
 * Phase 4 — Structured Recommendation Builder
 *
 * Builds validated Recommendation documents from rule evaluation outputs.
 * Template-driven — deterministic, never fabricates content.
 * All recommendations default to human_review_required=true.
 */

const { randomUUID: uuidv4 } = require('node:crypto');
const { requiresHumanReview } = require('./rules');

/**
 * Build a Recommendation document object ready for MongoDB persistence.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {string} params.agent_run_id
 * @param {string} params.agent_name
 * @param {string} params.agent_version
 * @param {string} params.type           - Recommendation enum type
 * @param {string} params.priority       - LOW | MEDIUM | HIGH | CRITICAL
 * @param {string} params.title
 * @param {string} params.recommendation_text
 * @param {string[]} params.action_items
 * @param {object} params.evidence        - structured evidence from rules/ML
 * @param {object[]} [params.model_references]
 * @param {string[]} [params.rule_references]
 * @param {number} [params.confidence]    - 0.0 to 1.0
 * @param {string[]} [params.uncertainty]
 * @returns {object} Recommendation document
 */
function buildRecommendation({
  request_id,
  agent_run_id,
  agent_name,
  agent_version,
  type,
  priority,
  title,
  recommendation_text,
  action_items = [],
  evidence,
  model_references = [],
  rule_references = [],
  confidence = 0.85,
  uncertainty = [],
}) {
  // Hard invariant: consequential types always require human review
  const human_review_required = requiresHumanReview(type);

  return {
    recommendation_id: `rec_${uuidv4()}`,
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type,
    priority,
    title,
    recommendation_text,
    action_items,
    evidence,
    model_references,
    rule_references,
    confidence,
    uncertainty,
    human_review_required,
    status: 'pending_review',
    review_details: {
      reviewer_id: null,
      reviewed_at: null,
      action: null,
      comment: null,
      modifications: null,
    },
  };
}

/**
 * Build an inventory replenishment recommendation.
 */
function buildInventoryReplenishmentRec({ request_id, agent_run_id, agent_name, agent_version, item, rule }) {
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'INVENTORY_REPLENISHMENT',
    priority: rule.priority,
    title: `Replenishment Required: ${item.blood_group} / ${item.component}`,
    recommendation_text: rule.reason,
    action_items: [
      `Review current ${item.blood_group} / ${item.component} inventory at ${item.location || 'blood bank'}.`,
      'Contact regional blood bank coordinator to initiate replenishment order.',
      'Verify incoming supply timeline and update inventory projections.',
      'Escalate to Medical Director if stock falls to zero before replenishment arrives.',
    ],
    evidence: {
      blood_group: item.blood_group,
      component: item.component,
      units_available: item.units_available,
      location: item.location || null,
      rule_triggered: rule.rule_id,
    },
    rule_references: [rule.rule_id],
    confidence: 0.95,
    uncertainty: ['Replenishment lead time unknown', 'Incoming donation rate may vary'],
  });
}

/**
 * Build an expiry mitigation recommendation.
 */
function buildExpiryMitigationRec({ request_id, agent_run_id, agent_name, agent_version, item, rule }) {
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'EXPIRY_MITIGATION',
    priority: rule.priority,
    title: `Expiry Alert: ${item.blood_group} / ${item.component}`,
    recommendation_text: rule.reason,
    action_items: [
      `Identify ${item.blood_group} / ${item.component} units expiring imminently.`,
      'Coordinate with clinical teams to prioritize use of near-expiry units.',
      'Assess feasibility of inter-facility transfer if local demand is insufficient.',
      'Document units wasted if not utilized prior to expiry.',
    ],
    evidence: {
      blood_group: item.blood_group,
      component: item.component,
      units_available: item.units_available,
      expiry_date: item.expiry_date,
      rule_triggered: rule.rule_id,
    },
    rule_references: [rule.rule_id],
    confidence: 0.95,
    uncertainty: ['Clinical utilization rate may change'],
  });
}

/**
 * Build a demand-driven replenishment recommendation.
 */
function buildDemandReplenishmentRec({
  request_id, agent_run_id, agent_name, agent_version,
  blood_group, component, horizon, forecast_units, current_units,
  model_name, model_version, priority,
}) {
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'INVENTORY_REPLENISHMENT',
    priority,
    title: `Demand-Driven Replenishment: ${blood_group} / ${component} (${horizon})`,
    recommendation_text: `Demand forecast for ${blood_group} / ${component} over the next ${horizon.replace('_', ' ')} is ${forecast_units.toFixed(1)} unit(s). Current inventory is ${current_units !== undefined ? current_units : 'unknown'} unit(s). Replenishment recommended.`,
    action_items: [
      `Initiate procurement for ${blood_group} / ${component} based on ${horizon.replace('_', ' ')} forecast.`,
      'Cross-reference with scheduled procedures and historical usage patterns.',
      'Alert blood bank coordinator to anticipated demand increase.',
    ],
    evidence: {
      blood_group,
      component,
      forecast_units,
      current_units: current_units !== undefined ? current_units : null,
      horizon,
      model_used: model_name,
    },
    model_references: [{ model_name, model_version, prediction_type: 'demand_forecast' }],
    confidence: 0.80,
    uncertainty: [
      'Forecast accuracy varies by horizon length',
      `Model expected MAE applies over ${horizon.replace('_', ' ')} window`,
    ],
  });
}

/**
 * Build a donor mobilization recommendation.
 * Always includes the behavioral-propensity-only safety disclaimer.
 */
function buildDonorMobilizationRec({
  request_id, agent_run_id, agent_name, agent_version,
  donor_id, blood_group, return_probability, rule,
  model_name, model_version, safety_disclaimer,
}) {
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'DONOR_MOBILIZATION',
    priority: rule.priority,
    title: `Donor Outreach Candidate: ${blood_group || 'Unknown Blood Group'}`,
    recommendation_text: [
      rule.reason,
      safety_disclaimer,
    ].join(' | '),
    action_items: rule.mobilization_recommended ? [
      'Present donor outreach candidate to blood bank coordinator for human review.',
      'Verify donor contact information and consent status before outreach.',
      'Conduct clinical eligibility screening before any donation appointment.',
      'Do NOT contact donor without clinical staff authorization.',
    ] : [
      'Donor not prioritized for immediate outreach based on behavioral propensity model.',
      'Re-evaluate at next scheduled assessment cycle.',
    ],
    evidence: {
      donor_id: donor_id || null,
      blood_group: blood_group || null,
      return_probability,
      model_decision_threshold: 0.45,
      predicted_return: return_probability >= 0.45,
      rule_triggered: rule.rule_id,
      safety_note: 'Behavioral propensity only — not medical eligibility',
    },
    model_references: [{ model_name, model_version, prediction_type: 'donor_return' }],
    rule_references: [rule.rule_id],
    confidence: return_probability,
    uncertainty: [
      'Behavioral model does not account for donor health status',
      'Clinical screening required before donation',
      'Consent and availability not verified',
    ],
  });
}

/**
 * Build an emergency allocation advisory recommendation.
 * Always CRITICAL human_review_required with autonomy disclaimer.
 */
function buildEmergencyAllocationRec({
  request_id, agent_run_id, agent_name, agent_version,
  emergency_request, rule, autonomy_disclaimer,
}) {
  const { blood_group, component, units_required, urgency, hospital_id, request_id: em_req_id } = emergency_request;
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'EMERGENCY_ALLOCATION',
    priority: rule.priority,
    title: `Emergency Advisory: ${blood_group} / ${component} — ${urgency || 'UNSPECIFIED'} Urgency`,
    recommendation_text: [rule.reason, autonomy_disclaimer].join(' | '),
    action_items: [
      `Immediately notify on-call Medical Director of ${urgency || 'UNSPECIFIED'} urgency request.`,
      `Verify availability of ${units_required} unit(s) of ${blood_group} / ${component}.`,
      'Confirm ABO/Rh compatibility via blood bank laboratory — NOT via this system.',
      `Coordinate with requesting facility${hospital_id ? ` (${hospital_id})` : ''}.`,
      'All allocation actions require authorized clinical staff approval.',
    ],
    evidence: {
      emergency_request_id: em_req_id || null,
      hospital_id: hospital_id || null,
      blood_group,
      component,
      units_required,
      urgency,
      rule_triggered: rule.rule_id,
      autonomy_note: 'No autonomous action taken by agent',
    },
    rule_references: [rule.rule_id],
    confidence: 0.99, // rule-based, high confidence in triage classification
    uncertainty: [
      'Actual inventory availability not verified by agent',
      'Clinical compatibility determination requires laboratory',
    ],
  });
}

/**
 * Build an operational monitoring recommendation.
 */
function buildMonitoringRec({ request_id, agent_run_id, agent_name, agent_version, title, text, evidence }) {
  return buildRecommendation({
    request_id,
    agent_run_id,
    agent_name,
    agent_version,
    type: 'OPERATIONAL_MONITORING',
    priority: 'LOW',
    title,
    recommendation_text: text,
    action_items: ['Review operational summary at next scheduled review.'],
    evidence,
    confidence: 0.90,
    uncertainty: [],
  });
}

module.exports = {
  buildRecommendation,
  buildInventoryReplenishmentRec,
  buildExpiryMitigationRec,
  buildDemandReplenishmentRec,
  buildDonorMobilizationRec,
  buildEmergencyAllocationRec,
  buildMonitoringRec,
};
