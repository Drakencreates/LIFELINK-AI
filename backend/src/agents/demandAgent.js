/**
 * Phase 4 — Blood Demand Forecasting Agent
 *
 * Calls the frozen FastAPI demand forecasting endpoint for each
 * blood group/component pair provided, then applies demand rules
 * to generate INVENTORY_REPLENISHMENT recommendations.
 *
 * ML inference is delegated 100% to FastAPI — no model code here.
 */

const config = require('../config');
const { runAgent } = require('./core/agentRunner');
const { DEMAND_RULES } = require('./core/rules');
const { buildDemandReplenishmentRec, buildMonitoringRec } = require('./core/recommender');
const fastapiClient = require('../services/fastapiClient');

const AGENT_NAME = 'DemandForecastingAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

/**
 * Determine priority from forecast vs current stock ratio.
 */
function classifyDemandPriority(forecast_units, current_units) {
  if (current_units === undefined || current_units === null) return 'MEDIUM';
  const ratio = forecast_units / (current_units || 1);
  if (ratio >= DEMAND_RULES.CRITICAL_DEMAND_MULTIPLIER) return 'CRITICAL';
  if (ratio >= DEMAND_RULES.HIGH_DEMAND_MULTIPLIER) return 'HIGH';
  return 'MEDIUM';
}

/**
 * Run the Demand Forecasting Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {object[]} params.demand_inputs - Array of demand forecast request objects
 *   Each item: { blood_bank_id, blood_group, component, horizon, lag_1, lag_7, lag_14, lag_28,
 *                rolling_mean_7, rolling_mean_14, rolling_std_7, current_units? }
 * @returns {Promise<object>} AgentRun result
 */
async function run({ request_id, hospital_id = 'default', demand_inputs = [] }) {
  return runAgent({
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type: 'demand_forecast',
    request_id,
    hospital_id,
    input_references: {
      demand_inputs_count: demand_inputs.length,
      blood_groups: [...new Set(demand_inputs.map((d) => d.blood_group).filter(Boolean))],
    },
    run: async (context) => {
      const recommendations = [];
      const observations = [];
      const model_calls = [];

      if (!Array.isArray(demand_inputs) || demand_inputs.length === 0) {
        observations.push('No demand inputs provided — skipping demand forecast evaluation.');
        return {
          recommendations: [
            buildMonitoringRec({
              request_id,
              agent_run_id: context.agent_run_id,
              agent_name: AGENT_NAME,
              agent_version: AGENT_VERSION,
              title: 'Demand Forecasting: No Inputs Provided',
              text: 'No demand forecast inputs were provided.',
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

      for (const input of demand_inputs) {
        const { blood_group, component, horizon = '7_day', current_units, ...forecastPayload } = input;
        const callStart = Date.now();

        let forecastResult;
        try {
          forecastResult = await fastapiClient.predictDemand(
            { blood_group, component, horizon, ...forecastPayload },
            request_id
          );
        } catch (err) {
          observations.push(
            `Demand forecast failed for ${blood_group}/${component} (${horizon}): ${err.message}`
          );
          model_calls.push({
            model: 'demand_forecast_xgboost_v1',
            input: { blood_group, component, horizon },
            status: 'failed',
            error: err.code || err.message,
            latency_ms: Date.now() - callStart,
          });
          continue;
        }

        const forecast_units = forecastResult?.forecast?.units_requested;
        const model_name = forecastResult?.model?.model_name || 'demand_forecast_xgboost_v1';
        const model_version = forecastResult?.model?.model_version || '1.0.0';

        model_calls.push({
          model: model_name,
          input: { blood_group, component, horizon },
          output: { forecast_units },
          status: 'success',
          latency_ms: Date.now() - callStart,
        });

        if (forecast_units === undefined || forecast_units === null) {
          observations.push(`No forecast value returned for ${blood_group}/${component} (${horizon}).`);
          continue;
        }

        const priority = classifyDemandPriority(forecast_units, current_units);
        const needsReplenishment = priority === 'CRITICAL' || priority === 'HIGH' ||
          (current_units !== undefined && forecast_units > current_units);

        const obsText = `${blood_group}/${component} (${horizon}): forecast=${forecast_units.toFixed(1)} units` +
          (current_units !== undefined ? `, current=${current_units} units` : '') +
          `, priority=${priority}`;
        observations.push(obsText);

        if (needsReplenishment) {
          recommendations.push(
            buildDemandReplenishmentRec({
              request_id,
              agent_run_id: context.agent_run_id,
              agent_name: AGENT_NAME,
              agent_version: AGENT_VERSION,
              blood_group,
              component,
              horizon,
              forecast_units,
              current_units,
              model_name,
              model_version,
              priority,
            })
          );
        }
      }

      if (recommendations.length === 0) {
        recommendations.push(
          buildMonitoringRec({
            request_id,
            agent_run_id: context.agent_run_id,
            agent_name: AGENT_NAME,
            agent_version: AGENT_VERSION,
            title: 'Demand Forecast: No Replenishment Required',
            text: `Demand forecasts for ${demand_inputs.length} input(s) indicate current inventory is adequate.`,
            evidence: { inputs_evaluated: demand_inputs.length },
          })
        );
      }

      const successfulCalls = model_calls.filter((c) => c.status === 'success').length;
      return {
        recommendations,
        observations,
        rules_evaluated: [],
        tools_called: ['fastapiClient.predictDemand', 'classifyDemandPriority'],
        model_calls,
        confidence: successfulCalls > 0 ? (successfulCalls / demand_inputs.length) * 0.85 : 0.0,
        uncertainty: [
          'Demand forecast accuracy depends on quality of lag features provided',
          'Point-in-time forecast — re-evaluate as conditions change',
        ],
      };
    },
  });
}

module.exports = { run };
