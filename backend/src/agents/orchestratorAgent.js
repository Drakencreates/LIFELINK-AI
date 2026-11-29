/**
 * Phase 4 — Orchestrator Agent
 *
 * Coordinates all sub-agents based on request_type.
 * Aggregates sub-agent results into a single unified AgentRun.
 * Enforces global human_review_required=true for any consequential output.
 *
 * Supported request_types:
 *   "full_analysis"    — runs inventory + demand + donor + emergency agents
 *   "inventory_check"  — runs inventory + demand agents
 *   "donor_outreach"   — runs donor agent only
 *   "emergency_triage" — runs emergency agent only
 *   "feedback"         — runs feedback/evaluation agent
 */

const { randomUUID: uuidv4 } = require('node:crypto');
const config = require('../config');
const { getDBStatus } = require('../config/db');

const inventoryAgent = require('./inventoryAgent');
const demandAgent = require('./demandAgent');
const donorAgent = require('./donorAgent');
const emergencyAgent = require('./emergencyAgent');
const feedbackAgent = require('./feedbackAgent');

const AGENT_NAME = 'OrchestratorAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

const VALID_REQUEST_TYPES = [
  'full_analysis',
  'inventory_check',
  'donor_outreach',
  'emergency_triage',
  'feedback',
];

/**
 * Determine which sub-agents to invoke for a given request_type.
 */
function selectAgents(request_type) {
  switch (request_type) {
    case 'full_analysis':
      return ['inventory', 'demand', 'donor', 'emergency'];
    case 'inventory_check':
      return ['inventory', 'demand'];
    case 'donor_outreach':
      return ['donor'];
    case 'emergency_triage':
      return ['emergency'];
    case 'feedback':
      return ['feedback'];
    default:
      return ['inventory', 'demand', 'donor', 'emergency'];
  }
}

/**
 * Run the Orchestrator Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {string} params.request_type
 * @param {object} params.context
 *   context.inventory[]       - for inventory/demand agents
 *   context.demand_inputs[]   - for demand agent
 *   context.donors[]          - for donor agent
 *   context.emergency_request - for emergency agent
 *   context.evaluate_agent_run_id - for feedback agent
 *   context.outcome            - for feedback agent
 * @returns {Promise<object>} Aggregated orchestration result
 */
async function run({ request_id, request_type = 'full_analysis', context = {}, hospital_id = 'default' }) {
  const orchestrator_run_id = `orch_${uuidv4()}`;
  const startTime = Date.now();

  // Validate request_type
  if (!VALID_REQUEST_TYPES.includes(request_type)) {
    const err = new Error(`Invalid request_type: "${request_type}". Must be one of: ${VALID_REQUEST_TYPES.join(', ')}`);
    err.statusCode = 400;
    err.code = 'INVALID_REQUEST_TYPE';
    throw err;
  }

  const agentsToRun = selectAgents(request_type);
  console.log(`[Orchestrator] [${request_id}] Starting ${request_type} — sub-agents: [${agentsToRun.join(', ')}]`);

  const subAgentRuns = [];
  const allRecommendations = [];
  const allObservations = [];

  // Run sub-agents sequentially (safer than parallel for traceability)
  for (const agentKey of agentsToRun) {
    try {
      let result;
      switch (agentKey) {
        case 'inventory':
          result = await inventoryAgent.run({
            request_id,
            hospital_id,
            inventory: context.inventory || [],
          });
          break;
        case 'demand':
          result = await demandAgent.run({
            request_id,
            hospital_id,
            demand_inputs: context.demand_inputs || [],
          });
          break;
        case 'donor':
          result = await donorAgent.run({
            request_id,
            hospital_id,
            donors: context.donors || [],
          });
          break;
        case 'emergency':
          result = await emergencyAgent.run({
            request_id,
            hospital_id,
            emergency_request: context.emergency_request || null,
          });
          break;
        case 'feedback':
          result = await feedbackAgent.run({
            request_id,
            hospital_id,
            evaluate_agent_run_id: context.evaluate_agent_run_id || null,
            outcome: context.outcome || null,
          });
          break;
      }

      if (result) {
        subAgentRuns.push({
          agent_run_id: result.agent_run_id,
          agent_name: result.agent_name,
          status: result.status,
          recommendations_count: result.recommendation_documents?.length || 0,
          execution_latency_ms: result.execution_latency_ms,
        });
        allRecommendations.push(...(result.recommendation_documents || []));
        allObservations.push(...(result.observations || []));
      }
    } catch (subErr) {
      console.error(`[Orchestrator] [${request_id}] Sub-agent "${agentKey}" threw: ${subErr.message}`);
      subAgentRuns.push({
        agent_name: agentKey,
        status: 'failed',
        error: subErr.message,
      });
      allObservations.push(`Sub-agent "${agentKey}" failed: ${subErr.message}`);
    }
  }

  const execution_latency_ms = Date.now() - startTime;

  // Determine overall status
  const anyFailed = subAgentRuns.some((r) => r.status === 'failed');
  const allFailed = subAgentRuns.every((r) => r.status === 'failed');
  const overallStatus = allFailed ? 'failed' : anyFailed ? 'degraded' : 'completed';

  // Global human_review_required: true if any recommendation requires it
  const human_review_required = allRecommendations.length === 0
    ? false
    : allRecommendations.some((r) => r.human_review_required !== false);

  // Persist orchestrator AgentRun
  const orchestratorRunDoc = {
    agent_run_id: orchestrator_run_id,
    request_id,
    hospital_id,
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type,
    input_references: {
      request_type,
      inventory_items: (context.inventory || []).length,
      demand_inputs: (context.demand_inputs || []).length,
      donors: (context.donors || []).length,
      has_emergency_request: !!context.emergency_request,
      has_evaluate_run_id: !!context.evaluate_agent_run_id,
    },
    sub_agent_runs: subAgentRuns,
    tools_called: agentsToRun,
    model_calls: [],
    rules_evaluated: [],
    observations: allObservations,
    recommendations: allRecommendations.map((r) => r.recommendation_id),
    confidence: subAgentRuns.length > 0
      ? subAgentRuns.filter((r) => r.status !== 'failed').length / subAgentRuns.length
      : 0,
    uncertainty: anyFailed
      ? subAgentRuns.filter((r) => r.status === 'failed').map((r) => `${r.agent_name} failed`)
      : [],
    human_review_required,
    status: overallStatus,
    error_details: null,
    execution_latency_ms,
  };

  const dbStatus = getDBStatus();
  if (dbStatus.connected) {
    const AgentRun = require('../models/AgentRun');
    try {
      await AgentRun.create(orchestratorRunDoc);
    } catch (dbErr) {
      console.warn(`[Orchestrator] [${request_id}] Orchestrator AgentRun persistence failed: ${dbErr.message}`);
    }
  }

  console.log(
    `[Orchestrator] [${request_id}] ${overallStatus} in ${execution_latency_ms}ms` +
    ` | total_recs=${allRecommendations.length} | sub_agents=${subAgentRuns.length}`
  );

  return {
    agent_run_id: orchestrator_run_id,
    request_id,
    status: overallStatus,
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type,
    sub_agent_runs: subAgentRuns,
    recommendations: allRecommendations,
    observations: allObservations,
    human_review_required,
    confidence: orchestratorRunDoc.confidence,
    uncertainty: orchestratorRunDoc.uncertainty,
    execution_latency_ms,
    timestamp: new Date().toISOString(),
  };
}

module.exports = { run, VALID_REQUEST_TYPES };
