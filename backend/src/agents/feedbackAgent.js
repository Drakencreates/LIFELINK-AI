/**
 * Phase 4 — Feedback / Evaluation Agent
 *
 * Reads prior AgentRun and Recommendation documents from MongoDB
 * and produces an OPERATIONAL_MONITORING summary.
 * Does not call FastAPI. Does not modify any prior documents.
 */

const config = require('../config');
const { runAgent } = require('./core/agentRunner');
const { buildMonitoringRec } = require('./core/recommender');
const { getDBStatus } = require('../config/db');

const AGENT_NAME = 'FeedbackEvaluationAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

/**
 * Run the Feedback/Evaluation Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {string} [params.evaluate_agent_run_id]  - AgentRun ID to evaluate
 * @param {object} [params.outcome]                - Optional outcome data provided by caller
 * @returns {Promise<object>} AgentRun result
 */
async function run({ request_id, hospital_id = 'default', evaluate_agent_run_id, outcome }) {
  return runAgent({
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type: 'feedback_evaluation',
    request_id,
    hospital_id,
    input_references: {
      evaluate_agent_run_id: evaluate_agent_run_id || null,
      outcome_provided: !!outcome,
    },
    run: async (context) => {
      const observations = [];
      const recommendations = [];

      const dbStatus = getDBStatus();
      if (!dbStatus.connected) {
        observations.push('MongoDB not connected — feedback evaluation running in degraded mode.');
        recommendations.push(
          buildMonitoringRec({
            request_id,
            agent_run_id: context.agent_run_id,
            agent_name: AGENT_NAME,
            agent_version: AGENT_VERSION,
            title: 'Feedback Evaluation: Degraded Mode',
            text: 'MongoDB is unavailable. Cannot retrieve prior agent run for evaluation.',
            evidence: { mongodb_connected: false, evaluate_agent_run_id: evaluate_agent_run_id || null },
          })
        );
        return {
          recommendations,
          observations,
          rules_evaluated: [],
          tools_called: [],
          model_calls: [],
          confidence: 0.0,
          uncertainty: ['MongoDB not connected'],
        };
      }

      // Lazy-load AgentRun + Recommendation models
      const AgentRun = require('../models/AgentRun');
      const Recommendation = require('../models/Recommendation');

      let priorRun = null;
      let priorRecs = [];

      if (evaluate_agent_run_id) {
        // Scope lookup to this hospital's records only
        priorRun = await AgentRun.findOne({
          agent_run_id: evaluate_agent_run_id,
          hospital_id,
        }).lean();
        if (priorRun) {
          priorRecs = await Recommendation.find({
            agent_run_id: evaluate_agent_run_id,
            hospital_id,
          }).lean();
          observations.push(
            `Evaluating AgentRun ${evaluate_agent_run_id}: status=${priorRun.status}, ` +
            `agent=${priorRun.agent_name}, recommendations=${priorRecs.length}`
          );
        } else {
          observations.push(`AgentRun ${evaluate_agent_run_id} not found in MongoDB.`);
        }
      } else {
        observations.push('No specific agent_run_id provided — generating summary from outcome data only.');
      }

      // Build feedback summary
      const approvedCount = priorRecs.filter((r) => r.status === 'approved').length;
      const rejectedCount = priorRecs.filter((r) => r.status === 'rejected').length;
      const pendingCount = priorRecs.filter((r) => r.status === 'pending_review').length;

      const summaryParts = [];
      if (priorRun) {
        summaryParts.push(`Agent: ${priorRun.agent_name} v${priorRun.agent_version}`);
        summaryParts.push(`Execution: ${priorRun.status} (${priorRun.execution_latency_ms}ms)`);
        summaryParts.push(`Recommendations: ${priorRecs.length} total — ${approvedCount} approved, ${rejectedCount} rejected, ${pendingCount} pending`);
      }
      if (outcome) {
        summaryParts.push(`Outcome provided: ${JSON.stringify(outcome)}`);
      }

      recommendations.push(
        buildMonitoringRec({
          request_id,
          agent_run_id: context.agent_run_id,
          agent_name: AGENT_NAME,
          agent_version: AGENT_VERSION,
          title: priorRun
            ? `Feedback Summary: ${priorRun.agent_name} Run ${evaluate_agent_run_id}`
            : 'Feedback Summary: Outcome Data',
          text: summaryParts.length > 0
            ? summaryParts.join(' | ')
            : 'No prior run data available for evaluation.',
          evidence: {
            evaluate_agent_run_id: evaluate_agent_run_id || null,
            prior_run_status: priorRun?.status || null,
            recommendations_total: priorRecs.length,
            approved: approvedCount,
            rejected: rejectedCount,
            pending: pendingCount,
            outcome: outcome || null,
          },
        })
      );

      return {
        recommendations,
        observations,
        rules_evaluated: [],
        tools_called: ['AgentRun.findOne', 'Recommendation.find'],
        model_calls: [],
        confidence: priorRun ? 0.90 : 0.50,
        uncertainty: priorRun ? [] : ['No prior run found for the provided agent_run_id'],
      };
    },
  });
}

module.exports = { run };
