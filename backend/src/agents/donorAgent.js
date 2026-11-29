/**
 * Phase 4 — Donor Recommendation Agent
 *
 * Calls the frozen Phase 2.2 FastAPI donor return prediction endpoint
 * for each donor record provided, then applies donor propensity rules
 * to generate DONOR_MOBILIZATION recommendations.
 *
 * CRITICAL SAFETY INVARIANTS (enforced unconditionally):
 * - This agent predicts BEHAVIORAL RETURN PROPENSITY ONLY.
 * - It does NOT determine medical eligibility.
 * - It does NOT determine clinical suitability.
 * - It does NOT make ABO/Rh compatibility decisions.
 * - All recommendations require human_review_required=true.
 * - Safety disclaimer is embedded in every recommendation.
 */

const config = require('../config');
const { runAgent } = require('./core/agentRunner');
const { evaluateDonorPropensity, SAFETY_INVARIANTS } = require('./core/rules');
const { buildDonorMobilizationRec, buildMonitoringRec } = require('./core/recommender');
const fastapiClient = require('../services/fastapiClient');

const AGENT_NAME = 'DonorRecommendationAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

/**
 * Run the Donor Recommendation Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {object[]} params.donors  - Array of donor records
 *   Each item: { donor_id?, blood_group?, recency_months, frequency_times, time_months, ... }
 * @returns {Promise<object>} AgentRun result
 */
async function run({ request_id, hospital_id = 'default', donors = [] }) {
  return runAgent({
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type: 'donor_outreach',
    request_id,
    hospital_id,
    input_references: {
      donors_evaluated: donors.length,
      donor_ids: donors.map((d) => d.donor_id).filter(Boolean),
    },
    run: async (context) => {
      const recommendations = [];
      const observations = [];
      const model_calls = [];
      const rules_evaluated = [];

      if (!Array.isArray(donors) || donors.length === 0) {
        observations.push('No donor data provided — skipping donor propensity evaluation.');
        return {
          recommendations: [
            buildMonitoringRec({
              request_id,
              agent_run_id: context.agent_run_id,
              agent_name: AGENT_NAME,
              agent_version: AGENT_VERSION,
              title: 'Donor Evaluation: No Donors Provided',
              text: 'No donor records were provided for propensity evaluation.',
              evidence: { provided: false },
            }),
          ],
          observations,
          rules_evaluated: [],
          tools_called: [],
          model_calls: [],
          confidence: 1.0,
          uncertainty: [],
        };
      }

      for (const donor of donors) {
        const { donor_id, blood_group, ...donorFeatures } = donor;
        const callStart = Date.now();

        let predictionResult;
        try {
          predictionResult = await fastapiClient.predictDonorReturn(donorFeatures, request_id);
        } catch (err) {
          observations.push(
            `Donor prediction failed for donor ${donor_id || 'unknown'}: ${err.message}`
          );
          model_calls.push({
            model: 'donor_return_random_forest_v2',
            input: { donor_id: donor_id || null, blood_group: blood_group || null },
            status: 'failed',
            error: err.code || err.message,
            latency_ms: Date.now() - callStart,
          });
          continue;
        }

        const return_probability = predictionResult?.prediction?.return_probability;
        const model_name = predictionResult?.model?.model_name || 'donor_return_random_forest_v2';
        const model_version = predictionResult?.model?.model_version || '2.0.0';
        const threshold_applied = predictionResult?.prediction?.threshold_applied || 0.45;

        model_calls.push({
          model: model_name,
          input: { donor_id: donor_id || null },
          output: { return_probability, threshold_applied },
          status: 'success',
          latency_ms: Date.now() - callStart,
        });

        if (return_probability === undefined || return_probability === null) {
          observations.push(`No probability returned for donor ${donor_id || 'unknown'}.`);
          continue;
        }

        // Evaluate propensity rule
        const rule = evaluateDonorPropensity(return_probability);
        rules_evaluated.push({
          rule_id: rule.rule_id,
          donor_id: donor_id || null,
          priority: rule.priority,
          mobilization_recommended: rule.mobilization_recommended,
        });

        const obsText = `Donor ${donor_id || 'unknown'} (${blood_group || 'unknown'} blood group): ` +
          `return_probability=${(return_probability * 100).toFixed(1)}%, ` +
          `rule=${rule.rule_id}, priority=${rule.priority}`;
        observations.push(obsText);

        // Build recommendation (includes safety disclaimer unconditionally)
        recommendations.push(
          buildDonorMobilizationRec({
            request_id,
            agent_run_id: context.agent_run_id,
            agent_name: AGENT_NAME,
            agent_version: AGENT_VERSION,
            donor_id,
            blood_group,
            return_probability,
            rule,
            model_name,
            model_version,
            safety_disclaimer: SAFETY_INVARIANTS.DONOR_SAFETY_DISCLAIMER,
          })
        );
      }

      if (recommendations.length === 0) {
        recommendations.push(
          buildMonitoringRec({
            request_id,
            agent_run_id: context.agent_run_id,
            agent_name: AGENT_NAME,
            agent_version: AGENT_VERSION,
            title: 'Donor Evaluation: No Recommendations Generated',
            text: 'All donor predictions failed or returned no actionable propensity scores.',
            evidence: { donors_evaluated: donors.length, successful_predictions: 0 },
          })
        );
      }

      const successfulCalls = model_calls.filter((c) => c.status === 'success').length;
      return {
        recommendations,
        observations,
        rules_evaluated,
        tools_called: ['fastapiClient.predictDonorReturn', 'evaluateDonorPropensity'],
        model_calls,
        confidence: successfulCalls > 0 ? (successfulCalls / donors.length) * 0.85 : 0.0,
        uncertainty: [
          SAFETY_INVARIANTS.DONOR_SAFETY_DISCLAIMER,
          'Model predicts propensity based on historical donation behavior only',
          'Clinical screening and eligibility assessment required before any outreach',
        ],
      };
    },
  });
}

module.exports = { run };
