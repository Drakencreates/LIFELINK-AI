const jwt = require('jsonwebtoken');
const config = require('../config');

/**
 * Secure JWT Token Generation and Verification Service.
 */
class JwtService {
  /**
   * Generates a signed JWT with standard multi-tenant claims.
   *
   * @param {object} user - User context object containing user_id, hospital_id, and role
   * @param {object} [options] - Custom signing options (e.g., custom expiresIn)
   * @returns {string} Signed JWT token string
   */
  generateToken(user, options = {}) {
    if (!user || typeof user !== 'object') {
      const err = new Error('User context is required for token generation.');
      err.statusCode = 400;
      err.code = 'INVALID_TOKEN_PAYLOAD';
      throw err;
    }

    const userId = user.user_id || user.sub;
    const hospitalId = user.hospital_id;
    const role = user.role;

    if (!userId || !hospitalId || !role) {
      const err = new Error('Token payload requires sub (user_id), hospital_id, and role.');
      err.statusCode = 400;
      err.code = 'MISSING_TOKEN_CLAIMS';
      throw err;
    }

    // Explicitly construct payload to prevent sensitive data leakage
    const payload = {
      sub: String(userId),
      hospital_id: String(hospitalId),
      role: String(role)
    };

    const secret = config.JWT_SECRET;
    const expiresIn = options.expiresIn || config.JWT_EXPIRES_IN || '1h';

    return jwt.sign(payload, secret, {
      expiresIn,
      issuer: 'lifelink-ai-auth',
      audience: 'lifelink-ai-api'
    });
  }

  /**
   * Verifies and decodes a JWT token.
   *
   * @param {string} token - JWT token string to verify
   * @param {object} [options] - Custom verification options
   * @returns {object} Decoded token payload
   */
  verifyToken(token, options = {}) {
    if (!token || typeof token !== 'string') {
      const err = new Error('Authentication token is missing or invalid.');
      err.statusCode = 401;
      err.code = 'MISSING_TOKEN';
      throw err;
    }

    const secret = options.secret || config.JWT_SECRET;

    try {
      const decoded = jwt.verify(token, secret, {
        issuer: 'lifelink-ai-auth',
        audience: 'lifelink-ai-api',
        ...options
      });

      if (!decoded.sub || !decoded.hospital_id || !decoded.role) {
        const err = new Error('Token is missing mandatory authentication claims.');
        err.statusCode = 401;
        err.code = 'INVALID_TOKEN_CLAIMS';
        throw err;
      }

      return decoded;
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        const expiredErr = new Error('Authentication token has expired.');
        expiredErr.statusCode = 401;
        expiredErr.code = 'TOKEN_EXPIRED';
        expiredErr.expiredAt = err.expiredAt;
        throw expiredErr;
      }

      if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
        const invalidErr = new Error('Authentication token is malformed or invalid.');
        invalidErr.statusCode = 401;
        invalidErr.code = 'INVALID_TOKEN';
        throw invalidErr;
      }

      throw err;
    }
  }
}

module.exports = new JwtService();
