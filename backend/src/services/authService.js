const passwordService = require('./passwordService');
const jwtService = require('./jwtService');
const User = require('../models/User');

/**
 * High-level Authentication Service coordinating User retrieval,
 * password verification, status enforcement, and JWT token issuance.
 */
class AuthService {
  constructor() {
    this.passwordService = passwordService;
    this.jwtService = jwtService;
  }

  /**
   * Hashes a plaintext password for user creation or password updates.
   *
   * @param {string} password - Plaintext password
   * @returns {Promise<string>} Password hash
   */
  async hashPassword(password) {
    return this.passwordService.hashPassword(password);
  }

  /**
   * Verifies a plaintext password against a stored hash.
   *
   * @param {string} plaintext - Plaintext attempt
   * @param {string} hash - Stored password hash
   * @returns {Promise<boolean>} True if matching
   */
  async verifyPassword(plaintext, hash) {
    return this.passwordService.verifyPassword(plaintext, hash);
  }

  /**
   * Generates a signed authentication token for an authorized user.
   *
   * @param {object} user - User context
   * @param {object} [options] - JWT options
   * @returns {string} Signed JWT token
   */
  generateToken(user, options = {}) {
    return this.jwtService.generateToken(user, options);
  }

  /**
   * Verifies an authentication token and extracts the claims.
   *
   * @param {string} token - JWT token string
   * @param {object} [options] - Verification options
   * @returns {object} Decoded claims
   */
  verifyToken(token, options = {}) {
    return this.jwtService.verifyToken(token, options);
  }

  /**
   * Authenticates a user by email, password, and optional hospital_id.
   * Enforces account status checks and returns safe user information with a JWT.
   *
   * @param {object} credentials
   * @param {string} credentials.email - User email address
   * @param {string} credentials.password - Plaintext password
   * @param {string} [credentials.hospital_id] - Optional hospital ID for scoped lookup
   * @param {object} [options]
   * @param {object} [options.userModel] - Optional mock/custom User model for testing
   * @returns {Promise<object>} Safe authenticated user context with token
   */
  async authenticateUser({ email, password, hospital_id }, options = {}) {
    if (!email || typeof email !== 'string' || !email.trim()) {
      const err = new Error("Field 'email' is required for authentication.");
      err.statusCode = 400;
      err.code = 'MISSING_EMAIL';
      throw err;
    }

    if (!password || typeof password !== 'string') {
      const err = new Error("Field 'password' is required for authentication.");
      err.statusCode = 400;
      err.code = 'MISSING_PASSWORD';
      throw err;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const query = { email: normalizedEmail };

    if (hospital_id && typeof hospital_id === 'string' && hospital_id.trim()) {
      query.hospital_id = hospital_id.trim();
    }

    const Model = options.userModel || User;
    const user = await Model.findOne(query);

    // Generic error to mitigate account enumeration
    if (!user) {
      const err = new Error('Invalid email or password.');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    const isPasswordValid = await this.passwordService.verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      const err = new Error('Invalid email or password.');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    // Account Status Validation
    if (user.status === 'inactive') {
      const err = new Error('Account is inactive. Please contact your hospital administrator.');
      err.statusCode = 403;
      err.code = 'ACCOUNT_INACTIVE';
      throw err;
    }

    if (user.status === 'suspended') {
      const err = new Error('Account has been suspended. Please contact support.');
      err.statusCode = 403;
      err.code = 'ACCOUNT_SUSPENDED';
      throw err;
    }

    if (user.status !== 'active') {
      const err = new Error(`Account status '${user.status}' is not authorized to log in.`);
      err.statusCode = 403;
      err.code = 'ACCOUNT_NOT_ACTIVE';
      throw err;
    }

    // Generate JWT token with standard claims
    const token = this.jwtService.generateToken({
      user_id: user.user_id,
      hospital_id: user.hospital_id,
      role: user.role
    });

    // Update last login timestamp if persisted model
    if (typeof user.save === 'function') {
      user.last_login_at = new Date();
      try {
        await user.save();
      } catch (saveErr) {
        // Non-blocking for login response
      }
    }

    // Return safe user context (never returns password_hash)
    return {
      user_id: user.user_id,
      hospital_id: user.hospital_id,
      name: user.name,
      role: user.role,
      user: {
        user_id: user.user_id,
        hospital_id: user.hospital_id,
        name: user.name,
        role: user.role
      },
      token
    };
  }
}

module.exports = new AuthService();
