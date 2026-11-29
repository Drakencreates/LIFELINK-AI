const bcrypt = require('bcrypt');
const config = require('../config');

/**
 * Secure Password Hashing and Verification Service.
 */
class PasswordService {
  /**
   * Hashes a plaintext password using bcrypt.
   *
   * @param {string} plaintext - Plaintext password to hash
   * @returns {Promise<string>} Salted and hashed password
   */
  async hashPassword(plaintext) {
    if (!plaintext || typeof plaintext !== 'string') {
      const err = new Error('Password must be a non-empty string.');
      err.statusCode = 400;
      err.code = 'INVALID_PASSWORD_INPUT';
      throw err;
    }

    if (plaintext.length < 8) {
      const err = new Error('Password must be at least 8 characters long.');
      err.statusCode = 400;
      err.code = 'PASSWORD_TOO_SHORT';
      throw err;
    }

    const saltRounds = config.BCRYPT_SALT_ROUNDS || 10;
    return bcrypt.hash(plaintext, saltRounds);
  }

  /**
   * Securely compares a plaintext password with a stored bcrypt hash.
   *
   * @param {string} plaintext - Plaintext password attempt
   * @param {string} hash - Stored password hash
   * @returns {Promise<boolean>} True if password matches hash, false otherwise
   */
  async verifyPassword(plaintext, hash) {
    if (!plaintext || !hash || typeof plaintext !== 'string' || typeof hash !== 'string') {
      return false;
    }

    try {
      return await bcrypt.compare(plaintext, hash);
    } catch {
      return false;
    }
  }
}

module.exports = new PasswordService();
