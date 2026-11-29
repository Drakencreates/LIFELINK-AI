const express = require('express');
const router = express.Router();

const authService = require('../services/authService');
const passwordService = require('../services/passwordService');
const { requireAuth } = require('../middleware/auth');
const User = require('../models/User');

// ─── POST /api/auth/login ───────────────────────────────────────────────────

router.post('/login', async (req, res, next) => {
  try {
    const { email, password, hospital_id } = req.body || {};

    if (!email || typeof email !== 'string' || !email.trim()) {
      const err = new Error("Field 'email' is required.");
      err.statusCode = 400;
      err.code = 'MISSING_EMAIL';
      throw err;
    }

    if (!password || typeof password !== 'string') {
      const err = new Error("Field 'password' is required.");
      err.statusCode = 400;
      err.code = 'MISSING_PASSWORD';
      throw err;
    }

    const authResult = await authService.authenticateUser({
      email,
      password,
      hospital_id
    });

    res.status(200).json({
      success: true,
      user: authResult.user,
      token: authResult.token
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/auth/me ───────────────────────────────────────────────────────

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findOne({ user_id: req.user.user_id });

    if (!user) {
      const err = new Error(`User '${req.user.user_id}' not found.`);
      err.statusCode = 404;
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    if (user.status !== 'active') {
      const err = new Error(`User account status '${user.status}' is not authorized.`);
      err.statusCode = 403;
      err.code = user.status === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_INACTIVE';
      throw err;
    }

    res.status(200).json({
      success: true,
      user: {
        user_id: user.user_id,
        hospital_id: user.hospital_id,
        name: user.name,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/auth/logout ──────────────────────────────────────────────────

router.post('/logout', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
});

// ─── POST /api/auth/change-password ─────────────────────────────────────────

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body || {};

    if (!current_password || typeof current_password !== 'string') {
      const err = new Error("Field 'current_password' is required.");
      err.statusCode = 400;
      err.code = 'MISSING_CURRENT_PASSWORD';
      throw err;
    }

    if (!new_password || typeof new_password !== 'string') {
      const err = new Error("Field 'new_password' is required.");
      err.statusCode = 400;
      err.code = 'MISSING_NEW_PASSWORD';
      throw err;
    }

    const user = await User.findOne({ user_id: req.user.user_id });

    if (!user) {
      const err = new Error(`User '${req.user.user_id}' not found.`);
      err.statusCode = 404;
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    const isCurrentValid = await passwordService.verifyPassword(
      current_password,
      user.password_hash
    );

    if (!isCurrentValid) {
      const err = new Error('Current password is incorrect.');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    // Hash and validate new password
    const newHash = await passwordService.hashPassword(new_password);
    user.password_hash = newHash;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully.'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
