/**
 * Phase 4 — Agent Runner (Base Infrastructure)
 *
 * Provides shared scaffolding for all agents:
 * - agent_run_id generation
 * - start/complete/fail lifecycle
 * - execution timing
 * - AgentRun + Recommendation MongoDB persistence (non-blocking)
 * - structured error wrapping
 */

const { randomUUID: uuidv4 } = require('node:crypto');
const { getDBStatus } = require('../../config/db');

// Lazy-load models to avoid circular dep issues at require-time
let AgentRun, Recommendation;
function getModels() {
  if (!AgentRun) AgentRun = require('../../models/AgentRun');
  if (!Recommendation) Recommendation = require('../../models/Recommendation');
  return { AgentRun, Recommendation };
}

/**
 * Run an agent function with full lifecycle management.
 *
 * @param {object} options
 * @param {string} options.agent_name      - Agent identifier string
 * @param {string} options.agent_version   - Semver version string
 * @param {string} options.request_type    - e.g. "inventory_check"
 * @param {string} options.request_id      - Trace ID from Express request
 * @param {object} options.input_references - Structured summary of inputs
 * @param {Function} options.run           - async fn(context) → { recommendations, observations, tools_called, model_calls, rules_evaluated, confidence, uncertainty }
 * @returns {Promise<object>} AgentRun result document
 */
async function runAgent({
  agent_name,
  agent_version,
  request_type,
  request_id,
  hospital_id = 'default',
  input_references = {},
  run,
}) {
  const agent_run_id = `run_${uuidv4()}`;
  const startTime = Date.now();

  // Context passed into the run function
  const context = { agent_run_id, request_id, hospital_id };

  let agentResult = {
    recommendations: [],
    observations: [],
    tools_called: [],
    model_calls: [],
    rules_evaluated: [],
    confidence: 1.0,
    uncertainty: [],
    status: 'completed',
    error_details: null,
  };

  try {
    const result = await run(context);
    agentResult = { ...agentResult, ...result, status: 'completed' };
  } catch (err) {
    agentResult.status = 'failed';
    agentResult.error_details = {
      message: err.message,
      code: err.code || 'AGENT_EXECUTION_ERROR',
    };
    console.error(`[Agent:${agent_name}] [${request_id}] Execution failed: ${err.message}`);
  }

  const execution_latency_ms = Date.now() - startTime;

  // Determine human_review_required: true if any recommendation requires it
  const human_review_required =
    agentResult.recommendations.length === 0
      ? false
      : agentResult.recommendations.some((r) => r.human_review_required !== false);

  const agentRunDoc = {
    agent_run_id,
    request_id,
    hospital_id,
    agent_name,
    agent_version,
    request_type,
    input_references,
    sub_agent_runs: agentResult.sub_agent_runs || [],
    tools_called: agentResult.tools_called,
    model_calls: agentResult.model_calls,
    rules_evaluated: agentResult.rules_evaluated,
    observations: agentResult.observations,
    recommendations: agentResult.recommendations.map((r) => r.recommendation_id),
    confidence: agentResult.confidence,
    uncertainty: agentResult.uncertainty,
    human_review_required,
    status: agentResult.status,
    error_details: agentResult.error_details,
    execution_latency_ms,
  };

  // Persist to MongoDB (non-blocking — degraded mode safe)
  const dbStatus = getDBStatus();
  if (dbStatus.connected) {
    const { AgentRun: AgentRunModel, Recommendation: RecommendationModel } = getModels();
    try {
      await AgentRunModel.create(agentRunDoc);
    } catch (dbErr) {
      console.warn(`[Agent:${agent_name}] [${request_id}] AgentRun persistence failed: ${dbErr.message}`);
    }
    // Persist each recommendation document (inject hospital_id for tenant isolation)
    for (const rec of agentResult.recommendations) {
      try {
        await RecommendationModel.create({ ...rec, hospital_id });
      } catch (dbErr) {
        console.warn(`[Agent:${agent_name}] [${request_id}] Recommendation persistence failed: ${dbErr.message}`);
      }
    }
  }

  console.log(
    `[Agent:${agent_name}] [${request_id}] ${agentResult.status} in ${execution_latency_ms}ms` +
    ` | recs=${agentResult.recommendations.length} | human_review=${human_review_required}`
  );

  return {
    ...agentRunDoc,
    // Return full recommendation objects (not just IDs) for aggregation by orchestrator
    recommendation_documents: agentResult.recommendations,
  };
}

module.exports = { runAgent };
