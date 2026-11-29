/**
 * Phase 4 — Emergency Response Agent
 *
 * Performs deterministic rule-based triage of emergency blood requests.
 * Does NOT autonomously order blood, transfer blood, contact donors,
 * approve clinical actions, or make compatibility decisions.
 * All recommendations require human authorization.
 */

const config = require('../config');
const { runAgent } = require('./core/agentRunner');
const { evaluateEmergencyRequest, SAFETY_INVARIANTS } = require('./core/rules');
const { buildEmergencyAllocationRec, buildMonitoringRec } = require('./core/recommender');

const AGENT_NAME = 'EmergencyResponseAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

/**
 * Run the Emergency Response Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {object} params.emergency_request  - Emergency request object
 * @returns {Promise<object>} AgentRun result
 */
async function run({ request_id, hospital_id = 'default', emergency_request }) {
  return runAgent({
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type: 'emergency_triage',
    request_id,
    hospital_id,
    input_references: {
      emergency_request_id: emergency_request?.request_id || null,
      blood_group: emergency_request?.blood_group || null,
      component: emergency_request?.component || null,
      urgency: emergency_request?.urgency || null,
      units_required: emergency_request?.units_required || null,
    },
    run: async (context) => {
      const recommendations = [];
      const observations = [];
      const rules_evaluated = [];

      if (!emergency_request || !emergency_request.blood_group || !emergency_request.component) {
        observations.push('No valid emergency request provided — skipping emergency triage.');
        return {
          recommendations: [
            buildMonitoringRec({
              request_id,
              agent_run_id: context.agent_run_id,
              agent_name: AGENT_NAME,
              agent_version: AGENT_VERSION,
              title: 'Emergency Triage: No Request Provided',
              text: 'No emergency request data was provided for triage evaluation.',
              evidence: { provided: false },
            }),
          ],
          observations,
          rules_evaluated,
          tools_called: [],
          model_calls: [],
          confidence: 1.0,
          uncertainty: [],
        };
      }

      const rule = evaluateEmergencyRequest(emergency_request);
      rules_evaluated.push({ rule_id: rule.rule_id, priority: rule.priority });
      observations.push(rule.reason);
      observations.push(SAFETY_INVARIANTS.EMERGENCY_AUTONOMY_DISCLAIMER);

      recommendations.push(
        buildEmergencyAllocationRec({
          request_id,
          agent_run_id: context.agent_run_id,
          agent_name: AGENT_NAME,
          agent_version: AGENT_VERSION,
          emergency_request,
          rule,
          autonomy_disclaimer: SAFETY_INVARIANTS.EMERGENCY_AUTONOMY_DISCLAIMER,
        })
      );

      return {
        recommendations,
        observations,
        rules_evaluated,
        tools_called: ['evaluateEmergencyRequest'],
        model_calls: [],
        // Emergency recommendations always high confidence in triage classification
        confidence: 0.99,
        uncertainty: [
          'Blood compatibility verification requires laboratory — not performed by agent',
          'Actual inventory availability not checked by agent',
        ],
      };
    },
  });
}

module.exports = { run };
