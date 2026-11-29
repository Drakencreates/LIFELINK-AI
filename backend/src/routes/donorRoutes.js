/**
 * Phase 4.5 — Donor Routes
 *
 * POST /api/donors              — Register a donor
 * GET  /api/donors              — List donors for the authenticated hospital
 * GET  /api/donors/:donorId     — Get a specific donor
 * PUT  /api/donors/:donorId     — Update a donor
 *
 * Multi-Tenancy: hospital_id is ALWAYS sourced from req.user.hospital_id (JWT).
 * It is NEVER trusted from the request body or query params.
 *
 * Safety: Donor registration records contact & behavioral data only.
 * No medical eligibility is determined here.
 */

const express = require('express');
const router = express.Router();
const { randomUUID: uuidv4 } = require('node:crypto');
const Donor = require('../models/Donor');
const { requireAuth } = require('../middleware/auth');

// All donor routes require authentication
router.use(requireAuth);

// ─── POST /api/donors ──────────────────────────────────────────────────────
// Register a new donor within the authenticated hospital.

router.post('/', async (req, res, next) => {
  try {
    const hospitalId = req.user.hospital_id;

    const {
      full_name,
      age,
      gender,
      blood_group,
      phone,
      email,
      address,
      latitude,
      longitude,
      previous_donations,
      last_donation_date,
      consent_recorded,
    } = req.body;

    // Required field validation
    if (!full_name) {
      const err = new Error("Field 'full_name' is required.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    if (!blood_group) {
      const err = new Error("Field 'blood_group' is required.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    if (!gender) {
      const err = new Error("Field 'gender' is required.");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const donor = await Donor.create({
      donor_id: `donor_${uuidv4()}`,
      hospital_id: hospitalId,           // always from JWT — never from request body
      full_name,
      age,
      gender,
      blood_group,
      phone,
      email,
      address,
      latitude,
      longitude,
      previous_donations: previous_donations ?? 0,
      last_donation_date: last_donation_date || null,
      consent_recorded: consent_recorded ?? false,
      status: 'active',
    });

    console.log(`[Donors] [${req.requestId}] Donor '${donor.donor_id}' registered for hospital '${hospitalId}'`);

    res.status(201).json({
      success: true,
      donor: {
        donor_id: donor.donor_id,
        hospital_id: donor.hospital_id,
        full_name: donor.full_name,
        blood_group: donor.blood_group,
        gender: donor.gender,
        status: donor.status,
        created_at: donor.created_at,
      },
      request_id: req.requestId,
    });
  } catch (err) {
    // Re-throw Mongoose validation errors cleanly
    if (err.name === 'ValidationError') {
      const formatted = new Error(err.message);
      formatted.statusCode = 400;
      formatted.code = 'VALIDATION_ERROR';
      return next(formatted);
    }
    next(err);
  }
});

// ─── GET /api/donors ───────────────────────────────────────────────────────
// List all donors belonging to the authenticated hospital.

router.get('/', async (req, res, next) => {
  try {
    const hospitalId = req.user.hospital_id;

    // Optional query filters (blood_group, status)
    const filter = { hospital_id: hospitalId };
    if (req.query.blood_group) filter.blood_group = req.query.blood_group;
    if (req.query.status) filter.status = req.query.status;

    // Pagination
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const skip = parseInt(req.query.skip, 10) || 0;

    const donors = await Donor.find(filter)
      .select('-__v')
      .sort({ created_at: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Donor.countDocuments(filter);

    res.status(200).json({
      success: true,
      total,
      count: donors.length,
      donors,
      request_id: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/donors/:donorId ──────────────────────────────────────────────
// Fetch a single donor — scoped to authenticated hospital.

router.get('/:donorId', async (req, res, next) => {
  try {
    const { donorId } = req.params;
    const hospitalId = req.user.hospital_id;

    const donor = await Donor.findOne({
      donor_id: donorId,
      hospital_id: hospitalId,        // tenant boundary: 404 if not this hospital's donor
    }).select('-__v').lean();

    if (!donor) {
      const err = new Error(`Donor '${donorId}' not found.`);
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    res.status(200).json({ success: true, donor, request_id: req.requestId });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/donors/:donorId ──────────────────────────────────────────────
// Update a donor — scoped to authenticated hospital.

router.put('/:donorId', async (req, res, next) => {
  try {
    const { donorId } = req.params;
    const hospitalId = req.user.hospital_id;

    // Only allow updating safe non-identity fields
    const ALLOWED_UPDATES = [
      'full_name', 'age', 'gender', 'phone', 'email', 'address',
      'latitude', 'longitude', 'previous_donations', 'last_donation_date',
      'consent_recorded', 'status',
    ];

    const updates = {};
    for (const key of ALLOWED_UPDATES) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    // Prevent hospital_id / blood_group changes via update
    if (Object.keys(updates).length === 0) {
      const err = new Error('No valid fields provided for update.');
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    updates.updated_at = new Date();

    const donor = await Donor.findOneAndUpdate(
      { donor_id: donorId, hospital_id: hospitalId },  // tenant boundary
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-__v').lean();

    if (!donor) {
      const err = new Error(`Donor '${donorId}' not found.`);
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    console.log(`[Donors] [${req.requestId}] Donor '${donorId}' updated for hospital '${hospitalId}'`);

    res.status(200).json({ success: true, donor, request_id: req.requestId });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const formatted = new Error(err.message);
      formatted.statusCode = 400;
      formatted.code = 'VALIDATION_ERROR';
      return next(formatted);
    }
    next(err);
  }
});

module.exports = router;
