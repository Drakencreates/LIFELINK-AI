/**
 * Phase 4 — Agent Routes
 *
 * POST /api/agents/analyze       — Run orchestrator analysis
 * GET  /api/agents/runs/:id      — Retrieve a specific AgentRun
 * GET  /api/agents/health        — Agent subsystem health check
 *
 * Phase 4.5 — Multi-Tenancy: requireAuth on analyze and runs/:id.
 * hospital_id flows from req.user.hospital_id into orchestrator and run scoping.
 */

const express = require('express');
const router = express.Router();
const orchestrator = require('../agents/orchestratorAgent');
const { getDBStatus } = require('../config/db');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');

// ─── POST /api/agents/analyze ─────────────────────────────────────────────

router.post('/analyze', requireAuth, async (req, res, next) => {
  try {
    const { request_type, context } = req.body;

    // Validate request_type presence
    if (!request_type) {
      const err = new Error("Field 'request_type' is required.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    // Validate context is an object if provided
    if (context !== undefined && (typeof context !== 'object' || Array.isArray(context))) {
      const err = new Error("Field 'context' must be an object.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const result = await orchestrator.run({
      request_id: req.requestId,
      request_type,
      context: context || {},
      hospital_id: req.user.hospital_id,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/agents/runs/:agentRunId ─────────────────────────────────────

router.get('/runs/:agentRunId', requireAuth, async (req, res, next) => {
  try {
    const { agentRunId } = req.params;
    const hospitalId = req.user.hospital_id;

    const dbStatus = getDBStatus();
    if (!dbStatus.connected) {
      const err = new Error('MongoDB is not connected. Agent run history is unavailable.');
      err.statusCode = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    const AgentRun = require('../models/AgentRun');
    const agentRun = await AgentRun.findOne({
      agent_run_id: agentRunId,
      hospital_id: hospitalId,
    }).lean();

    if (!agentRun) {
      // Return 404 regardless of whether it exists in another tenant
      const err = new Error(`AgentRun '${agentRunId}' not found.`);
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    res.status(200).json(agentRun);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/agents/health ───────────────────────────────────────────────

router.get('/health', (req, res) => {
  const dbStatus = getDBStatus();
  res.status(200).json({
    status: 'ok',
    service: 'LifeLink AI Agent Subsystem',
    agent_version: config.AGENT_VERSION || '1.0.0',
    agents: [
      'OrchestratorAgent',
      'InventoryIntelligenceAgent',
      'DemandForecastingAgent',
      'DonorRecommendationAgent',
      'EmergencyResponseAgent',
      'FeedbackEvaluationAgent',
    ],
    mongodb: {
      connected: dbStatus.connected,
      readyState: dbStatus.readyState,
    },
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
