const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const passwordService = require('../src/services/passwordService');
const jwtService = require('../src/services/jwtService');
const authService = require('../src/services/authService');
const config = require('../src/config');

describe('Phase 4.5 — Step 2: Authentication & Security Services Suite', () => {

  describe('1. Password Hashing & Verification (passwordService)', () => {
    const rawPassword = 'SuperSecurePassword123!';

    test('1. Password hashing produces a non-empty string hash', async () => {
      const hash = await passwordService.hashPassword(rawPassword);
      assert.equal(typeof hash, 'string');
      assert.ok(hash.length > 20, 'Hash should be substantial bcrypt string');
    });

    test('2. Hash is different from plaintext password', async () => {
      const hash = await passwordService.hashPassword(rawPassword);
      assert.notEqual(hash, rawPassword);
      assert.ok(!hash.includes(rawPassword), 'Hash must not contain plaintext password');
    });

    test('3. Correct password verifies successfully against generated hash', async () => {
      const hash = await passwordService.hashPassword(rawPassword);
      const isMatch = await passwordService.verifyPassword(rawPassword, hash);
      assert.equal(isMatch, true);
    });

    test('4. Incorrect password fails verification', async () => {
      const hash = await passwordService.hashPassword(rawPassword);
      const isMatch = await passwordService.verifyPassword('WrongPassword123!', hash);
      assert.equal(isMatch, false);
    });

    test('5. Rejects short password (< 8 chars) or invalid input', async () => {
      await assert.rejects(async () => {
        await passwordService.hashPassword('short');
      }, (err) => {
        assert.equal(err.code, 'PASSWORD_TOO_SHORT');
        return true;
      });

      await assert.rejects(async () => {
        await passwordService.hashPassword(null);
      }, (err) => {
        assert.equal(err.code, 'INVALID_PASSWORD_INPUT');
        return true;
      });
    });
  });

  describe('2. JWT Generation & Verification (jwtService)', () => {
    const mockUser = {
      user_id: 'USR-TEST-001',
      hospital_id: 'HOSP-CHD-001',
      role: 'BLOOD_BANK_STAFF',
      name: 'Dr. John Doe',
      password: 'plain_password_should_not_leak',
      password_hash: '$2b$12$hash_should_not_leak'
    };

    test('6. JWT generation succeeds and returns string token', () => {
      const token = jwtService.generateToken(mockUser);
      assert.equal(typeof token, 'string');
      assert.ok(token.split('.').length === 3, 'JWT should have 3 segments');
    });

    test('7. JWT payload contains required claims (sub, hospital_id, role)', () => {
      const token = jwtService.generateToken(mockUser);
      const decoded = jwtService.verifyToken(token);
      assert.equal(decoded.sub, mockUser.user_id);
      assert.equal(decoded.hospital_id, mockUser.hospital_id);
      assert.equal(decoded.role, mockUser.role);
    });

    test('8. JWT does NOT contain password or password_hash in payload', () => {
      const token = jwtService.generateToken(mockUser);
      const rawDecoded = jwt.decode(token);
      assert.equal(rawDecoded.password, undefined);
      assert.equal(rawDecoded.password_hash, undefined);
      assert.equal(rawDecoded.name, undefined);
    });

    test('9. Valid JWT verifies successfully', () => {
      const token = jwtService.generateToken(mockUser);
      const decoded = jwtService.verifyToken(token);
      assert.ok(decoded);
      assert.equal(decoded.sub, 'USR-TEST-001');
    });

    test('10. Tampered JWT signature fails verification with INVALID_TOKEN', () => {
      const token = jwtService.generateToken(mockUser);
      const parts = token.split('.');
      // Tamper signature segment
      const tampered = `${parts[0]}.${parts[1]}.tampered_signature_xyz`;

      assert.throws(() => {
        jwtService.verifyToken(tampered);
      }, (err) => {
        assert.equal(err.code, 'INVALID_TOKEN');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });

    test('11. Malformed or invalid JWT fails with INVALID_TOKEN', () => {
      assert.throws(() => {
        jwtService.verifyToken('not.a.valid.jwt');
      }, (err) => {
        assert.equal(err.code, 'INVALID_TOKEN');
        return true;
      });
    });

    test('12. Missing token throws MISSING_TOKEN', () => {
      assert.throws(() => {
        jwtService.verifyToken('');
      }, (err) => {
        assert.equal(err.code, 'MISSING_TOKEN');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });

    test('13. Expired JWT fails verification with TOKEN_EXPIRED', async () => {
      // Create token expired 1ms ago
      const expiredToken = jwtService.generateToken(mockUser, { expiresIn: '1ms' });
      await new Promise(resolve => setTimeout(resolve, 20));

      assert.throws(() => {
        jwtService.verifyToken(expiredToken);
      }, (err) => {
        assert.equal(err.code, 'TOKEN_EXPIRED');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });
  });

  describe('3. User Authentication Service (authService)', () => {
    let testPasswordHash;

    const mockActiveUser = {
      user_id: 'USR-101',
      hospital_id: 'HOSP-CHD-001',
      name: 'Alice Smith',
      email: 'alice@citygeneral.org',
      password_hash: '',
      role: 'HOSPITAL_ADMIN',
      status: 'active',
      last_login_at: null,
      save: async () => {}
    };

    const mockInactiveUser = {
      user_id: 'USR-102',
      hospital_id: 'HOSP-CHD-001',
      name: 'Bob Inactive',
      email: 'bob@citygeneral.org',
      password_hash: '',
      role: 'BLOOD_BANK_STAFF',
      status: 'inactive',
      save: async () => {}
    };

    const mockSuspendedUser = {
      user_id: 'USR-103',
      hospital_id: 'HOSP-CHD-001',
      name: 'Charlie Suspended',
      email: 'charlie@citygeneral.org',
      password_hash: '',
      role: 'DOCTOR_REVIEWER',
      status: 'suspended',
      save: async () => {}
    };

    function createMockUserModel(users) {
      return {
        findOne: async (query) => {
          return users.find(u => {
            const emailMatch = u.email.toLowerCase() === (query.email || '').toLowerCase();
            const hospMatch = query.hospital_id ? u.hospital_id === query.hospital_id : true;
            return emailMatch && hospMatch;
          }) || null;
        }
      };
    }

    test('14. Active user can authenticate with correct credentials', async () => {
      testPasswordHash = await passwordService.hashPassword('CorrectPassword123!');
      mockActiveUser.password_hash = testPasswordHash;

      const userModel = createMockUserModel([mockActiveUser]);
      const res = await authService.authenticateUser(
        { email: 'alice@citygeneral.org', password: 'CorrectPassword123!', hospital_id: 'HOSP-CHD-001' },
        { userModel }
      );

      assert.ok(res);
      assert.equal(res.user_id, 'USR-101');
      assert.equal(res.hospital_id, 'HOSP-CHD-001');
      assert.equal(res.role, 'HOSPITAL_ADMIN');
      assert.equal(res.name, 'Alice Smith');
      assert.ok(res.token);

      // Verify token decoded claims
      const decoded = jwtService.verifyToken(res.token);
      assert.equal(decoded.sub, 'USR-101');
      assert.equal(decoded.hospital_id, 'HOSP-CHD-001');
      assert.equal(decoded.role, 'HOSPITAL_ADMIN');
    });

    test('15. Authentication response NEVER exposes password_hash or password', async () => {
      const userModel = createMockUserModel([mockActiveUser]);
      const res = await authService.authenticateUser(
        { email: 'alice@citygeneral.org', password: 'CorrectPassword123!' },
        { userModel }
      );

      assert.equal(res.password_hash, undefined);
      assert.equal(res.password, undefined);
      assert.equal(res.user.password_hash, undefined);
      assert.equal(res.user.password, undefined);
    });

    test('16. Wrong password is rejected with INVALID_CREDENTIALS (401)', async () => {
      const userModel = createMockUserModel([mockActiveUser]);
      await assert.rejects(async () => {
        await authService.authenticateUser(
          { email: 'alice@citygeneral.org', password: 'WrongPassword999!' },
          { userModel }
        );
      }, (err) => {
        assert.equal(err.code, 'INVALID_CREDENTIALS');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });

    test('17. Non-existent user is rejected with INVALID_CREDENTIALS (401)', async () => {
      const userModel = createMockUserModel([mockActiveUser]);
      await assert.rejects(async () => {
        await authService.authenticateUser(
          { email: 'doesnotexist@citygeneral.org', password: 'AnyPassword123!' },
          { userModel }
        );
      }, (err) => {
        assert.equal(err.code, 'INVALID_CREDENTIALS');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });

    test('18. Inactive user is rejected with ACCOUNT_INACTIVE (403)', async () => {
      mockInactiveUser.password_hash = testPasswordHash;
      const userModel = createMockUserModel([mockInactiveUser]);

      await assert.rejects(async () => {
        await authService.authenticateUser(
          { email: 'bob@citygeneral.org', password: 'CorrectPassword123!' },
          { userModel }
        );
      }, (err) => {
        assert.equal(err.code, 'ACCOUNT_INACTIVE');
        assert.equal(err.statusCode, 403);
        return true;
      });
    });

    test('19. Suspended user is rejected with ACCOUNT_SUSPENDED (403)', async () => {
      mockSuspendedUser.password_hash = testPasswordHash;
      const userModel = createMockUserModel([mockSuspendedUser]);

      await assert.rejects(async () => {
        await authService.authenticateUser(
          { email: 'charlie@citygeneral.org', password: 'CorrectPassword123!' },
          { userModel }
        );
      }, (err) => {
        assert.equal(err.code, 'ACCOUNT_SUSPENDED');
        assert.equal(err.statusCode, 403);
        return true;
      });
    });

    test('20. Cross-hospital credential mismatch returns INVALID_CREDENTIALS (401)', async () => {
      const userModel = createMockUserModel([mockActiveUser]);
      await assert.rejects(async () => {
        await authService.authenticateUser(
          { email: 'alice@citygeneral.org', password: 'CorrectPassword123!', hospital_id: 'HOSP-DIFFERENT-999' },
          { userModel }
        );
      }, (err) => {
        assert.equal(err.code, 'INVALID_CREDENTIALS');
        assert.equal(err.statusCode, 401);
        return true;
      });
    });
  });

});
