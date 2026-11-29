/**
 * Phase 4 — Recommendation Routes
 *
 * GET  /api/recommendations/:recommendationId        — Retrieve a recommendation
 * POST /api/recommendations/:recommendationId/review — Human review action (HITL)
 *
 * Phase 4.5 — Multi-Tenancy: all queries scoped to req.user.hospital_id.
 * reviewer_id derived from authenticated JWT (req.user.user_id).
 */

const express = require('express');
const router = express.Router();
const { getDBStatus } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const VALID_REVIEW_ACTIONS = ['approved', 'rejected', 'modified'];

// ─── GET /api/recommendations/:recommendationId ───────────────────────────

router.get('/:recommendationId', requireAuth, async (req, res, next) => {
  try {
    const { recommendationId } = req.params;
    const hospitalId = req.user.hospital_id;

    const dbStatus = getDBStatus();
    if (!dbStatus.connected) {
      const err = new Error('MongoDB is not connected. Recommendation history is unavailable.');
      err.statusCode = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    const Recommendation = require('../models/Recommendation');
    const rec = await Recommendation.findOne({
      recommendation_id: recommendationId,
      hospital_id: hospitalId,
    }).lean();

    if (!rec) {
      // Return 404 regardless of whether it exists in another tenant
      const err = new Error(`Recommendation '${recommendationId}' not found.`);
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    res.status(200).json(rec);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/recommendations/:recommendationId/review ───────────────────

router.post('/:recommendationId/review', requireAuth, async (req, res, next) => {
  try {
    const { recommendationId } = req.params;
    const { action, comment, modifications } = req.body;
    const hospitalId = req.user.hospital_id;

    // reviewer_id always comes from the authenticated JWT — never from the request body
    const reviewer_id = req.user.user_id;

    // Validate required review fields
    if (!action) {
      const err = new Error("Field 'action' is required for review (approved | rejected | modified).");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    if (!VALID_REVIEW_ACTIONS.includes(action)) {
      const err = new Error(`Invalid action '${action}'. Must be one of: ${VALID_REVIEW_ACTIONS.join(', ')}.`);
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    if (action === 'modified' && !modifications) {
      const err = new Error("Field 'modifications' is required when action is 'modified'.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const dbStatus = getDBStatus();
    if (!dbStatus.connected) {
      const err = new Error('MongoDB is not connected. Review cannot be persisted.');
      err.statusCode = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    const Recommendation = require('../models/Recommendation');
    const rec = await Recommendation.findOne({
      recommendation_id: recommendationId,
      hospital_id: hospitalId,
    });

    if (!rec) {
      // Return 404 regardless of whether it exists in another tenant
      const err = new Error(`Recommendation '${recommendationId}' not found.`);
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    // HITL Safety Invariant: Agent cannot review its own recommendation
    if (reviewer_id === rec.agent_name) {
      const err = new Error(
        `HITL violation: reviewer_id '${reviewer_id}' matches the generating agent. ` +
        'An agent cannot review its own recommendation.'
      );
      err.statusCode = 403;
      err.code = 'HITL_VIOLATION';
      throw err;
    }

    // Check recommendation is still in reviewable state
    if (rec.status !== 'pending_review') {
      const err = new Error(
        `Recommendation '${recommendationId}' has already been reviewed (status: ${rec.status}).`
      );
      err.statusCode = 409;
      err.code = 'ALREADY_REVIEWED';
      throw err;
    }

    // Update recommendation with review
    rec.status = action;
    rec.review_details = {
      reviewer_id,
      reviewed_at: new Date(),
      action,
      comment: comment || null,
      modifications: modifications || null,
    };

    await rec.save();

    console.log(
      `[Recommendations] [${req.requestId}] Recommendation '${recommendationId}' reviewed: ` +
      `action=${action}, reviewer=${reviewer_id}, hospital=${hospitalId}`
    );

    res.status(200).json({
      recommendation_id: recommendationId,
      status: rec.status,
      review_details: rec.review_details,
      request_id: req.requestId,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
