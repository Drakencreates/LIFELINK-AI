const jwtService = require('../services/jwtService');

/**
 * Optional Authentication Context:
 * If an Authorization header is provided, it extracts and verifies the JWT.
 * If valid, attaches req.user = { user_id, hospital_id, role }.
 * If header is absent, req.user is set to null.
 * If header is present but token is invalid, expired, or malformed, rejects with 401.
 */
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    req.user = null;
    return next();
  }

  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Authorization header must use Bearer scheme.');
    err.statusCode = 401;
    err.code = 'INVALID_TOKEN_FORMAT';
    return next(err);
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    const err = new Error('Authentication token is missing.');
    err.statusCode = 401;
    err.code = 'MISSING_TOKEN';
    return next(err);
  }

  try {
    const decoded = jwtService.verifyToken(token);
    req.user = {
      user_id: decoded.sub,
      hospital_id: decoded.hospital_id,
      role: decoded.role
    };
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Mandatory Authentication Guard:
 * Requires a valid authenticated user context. Rejects with 401 if missing or invalid.
 */
const requireAuth = (req, res, next) => {
  if (!req.user || !req.user.user_id) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
      const err = new Error('Authentication token is required.');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    return authenticate(req, res, (err) => {
      if (err) return next(err);
      if (!req.user || !req.user.user_id) {
        const authErr = new Error('Authentication token is required.');
        authErr.statusCode = 401;
        authErr.code = 'UNAUTHORIZED';
        return next(authErr);
      }
      next();
    });
  }
  next();
};

/**
 * Role-Based Authorization Guard:
 * Requires authenticated user to have one of the specified roles.
 * Rejects with 401 if unauthenticated, or 403 if role is forbidden.
 *
 * @param {...string} roles - Permitted role strings (e.g., 'HOSPITAL_ADMIN', 'BLOOD_BANK_STAFF')
 */
const requireRole = (...roles) => {
  const allowedRoles = roles.flat();

  return (req, res, next) => {
    if (!req.user || !req.user.user_id) {
      const err = new Error('Authentication is required to access this resource.');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    if (!req.user.role || !allowedRoles.includes(req.user.role)) {
      const err = new Error(
        `Access denied: required role (${allowedRoles.join(' or ')}), but current user has role '${req.user.role || 'none'}'.`
      );
      err.statusCode = 403;
      err.code = 'FORBIDDEN_ROLE';
      return next(err);
    }

    next();
  };
};

/**
 * Helper to safely extract verified tenant ID from authenticated user context.
 * Never accepts client-provided input as an override.
 *
 * @param {object} req - Express request object
 * @returns {string|null} Verified hospital_id
 */
const getTenantId = (req) => {
  return req.user?.hospital_id || null;
};

/**
 * Tenant Boundary Guard:
 * Checks if the request contains an explicitly supplied hospital_id (in body, query, or params).
 * If supplied, verifies it matches req.user.hospital_id.
 * If conflicting, immediately rejects with 403 FORBIDDEN_TENANT.
 */
const enforceTenantBoundary = (req, res, next) => {
  if (!req.user || !req.user.hospital_id) {
    const err = new Error('Authentication is required for hospital-scoped operations.');
    err.statusCode = 401;
    err.code = 'UNAUTHORIZED';
    return next(err);
  }

  const explicitTenantId = req.body?.hospital_id || req.query?.hospital_id || req.params?.hospital_id;

  if (explicitTenantId && String(explicitTenantId).trim() !== String(req.user.hospital_id).trim()) {
    const err = new Error(
      `Tenant conflict: supplied hospital_id '${explicitTenantId}' does not match authenticated hospital context '${req.user.hospital_id}'.`
    );
    err.statusCode = 403;
    err.code = 'FORBIDDEN_TENANT';
    return next(err);
  }

  next();
};

module.exports = {
  authenticate,
  requireAuth,
  requireRole,
  getTenantId,
  enforceTenantBoundary
};
