const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const User = require('../src/models/User');
const passwordService = require('../src/services/passwordService');
const jwtService = require('../src/services/jwtService');
const config = require('../src/config');
const { requireAuth, requireRole } = require('../src/middleware/auth');
const express = require('express');

describe('Phase 4.5 — Step 3: Auth Routes, JWT Middleware & Role Authorization Suite', () => {
  let activeUserHash;
  let testUser;
  let testAdminUser;
  let testDoctorUser;
  let testInactiveUser;
  let testSuspendedUser;

  let validStaffToken;
  let validAdminToken;
  let validDoctorToken;

  // Set up mock DB or stub User.findOne
  const origFindOne = User.findOne;

  before(async () => {
    activeUserHash = await passwordService.hashPassword('Password12345!');

    testUser = {
      user_id: 'USR-STAFF-001',
      hospital_id: 'HOSP-CHD-001',
      name: 'John Staff',
      email: 'staff@citygeneral.org',
      password_hash: activeUserHash,
      role: 'BLOOD_BANK_STAFF',
      status: 'active',
      save: async function () { return this; }
    };

    testAdminUser = {
      user_id: 'USR-ADMIN-001',
      hospital_id: 'HOSP-CHD-001',
      name: 'Admin Alice',
      email: 'admin@citygeneral.org',
      password_hash: activeUserHash,
      role: 'HOSPITAL_ADMIN',
      status: 'active',
      save: async function () { return this; }
    };

    testDoctorUser = {
      user_id: 'USR-DOC-001',
      hospital_id: 'HOSP-CHD-001',
      name: 'Dr. Sarah',
      email: 'doctor@citygeneral.org',
      password_hash: activeUserHash,
      role: 'DOCTOR_REVIEWER',
      status: 'active',
      save: async function () { return this; }
    };

    testInactiveUser = {
      user_id: 'USR-INACTIVE-001',
      hospital_id: 'HOSP-CHD-001',
      name: 'Inactive User',
      email: 'inactive@citygeneral.org',
      password_hash: activeUserHash,
      role: 'BLOOD_BANK_STAFF',
      status: 'inactive',
      save: async function () { return this; }
    };

    testSuspendedUser = {
      user_id: 'USR-SUSPEND-001',
      hospital_id: 'HOSP-CHD-001',
      name: 'Suspended User',
      email: 'suspended@citygeneral.org',
      password_hash: activeUserHash,
      role: 'DOCTOR_REVIEWER',
      status: 'suspended',
      save: async function () { return this; }
    };

    const userRegistry = [
      testUser,
      testAdminUser,
      testDoctorUser,
      testInactiveUser,
      testSuspendedUser
    ];

    User.findOne = (query) => {
      const match = userRegistry.find(u => {
        if (query.user_id && u.user_id === query.user_id) return true;
        if (query.email && u.email.toLowerCase() === query.email.toLowerCase()) {
          if (query.hospital_id) return u.hospital_id === query.hospital_id;
          return true;
        }
        return false;
      });
      return Promise.resolve(match || null);
    };

    validStaffToken = jwtService.generateToken(testUser);
    validAdminToken = jwtService.generateToken(testAdminUser);
    validDoctorToken = jwtService.generateToken(testDoctorUser);
  });

  after(() => {
    User.findOne = origFindOne;
  });

  // ─── 1. POST /api/auth/login ──────────────────────────────────────────────

  describe('1. POST /api/auth/login', () => {
    test('1. Valid credentials returns 200, JWT token, and safe user profile', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'staff@citygeneral.org',
          password: 'Password12345!'
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token, 'Token must be returned');
      assert.equal(res.body.user.user_id, 'USR-STAFF-001');
      assert.equal(res.body.user.hospital_id, 'HOSP-CHD-001');
      assert.equal(res.body.user.role, 'BLOOD_BANK_STAFF');
      assert.equal(res.body.user.name, 'John Staff');
      assert.equal(res.body.user.password_hash, undefined, 'password_hash must never be returned');
      assert.equal(res.body.user.password, undefined);
    });

    test('2. Wrong password is rejected with 401 INVALID_CREDENTIALS', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'staff@citygeneral.org',
          password: 'IncorrectPassword999!'
        });

      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
      assert.equal(res.body.token, undefined);
    });

    test('3. Non-existent email is rejected with generic 401 INVALID_CREDENTIALS', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'nonexistent@hospital.org',
          password: 'Password12345!'
        });

      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
    });

    test('4. Inactive user login is rejected with 403 ACCOUNT_INACTIVE', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'inactive@citygeneral.org',
          password: 'Password12345!'
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'ACCOUNT_INACTIVE');
    });

    test('5. Suspended user login is rejected with 403 ACCOUNT_SUSPENDED', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'suspended@citygeneral.org',
          password: 'Password12345!'
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'ACCOUNT_SUSPENDED');
    });

    test('6. Missing email or password returns 400 Bad Request', async () => {
      const resNoPass = await request(app)
        .post('/api/auth/login')
        .send({ email: 'staff@citygeneral.org' });
      assert.equal(resNoPass.status, 400);

      const resNoEmail = await request(app)
        .post('/api/auth/login')
        .send({ password: 'Password12345!' });
      assert.equal(resNoEmail.status, 400);
    });
  });

  // ─── 2. JWT Middleware & Verification ─────────────────────────────────────

  describe('2. JWT Authentication Middleware', () => {
    test('7. Missing Authorization header on protected route returns 401 UNAUTHORIZED', async () => {
      const res = await request(app).get('/api/auth/me');
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'UNAUTHORIZED');
    });

    test('8. Malformed Authorization header (no Bearer scheme) returns 401', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Basic dXNlcjpwYXNz');
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_TOKEN_FORMAT');
    });

    test('9. Tampered JWT token returns 401 INVALID_TOKEN', async () => {
      const parts = validStaffToken.split('.');
      const tampered = `${parts[0]}.${parts[1]}.tampered_bad_sig`;
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tampered}`);
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_TOKEN');
    });

    test('10. Expired JWT token returns 401 TOKEN_EXPIRED', async () => {
      const expiredToken = jwtService.generateToken(testUser, { expiresIn: '1ms' });
      await new Promise(r => setTimeout(r, 20));

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
    });

    test('11. Wrong JWT issuer returns 401 INVALID_TOKEN', () => {
      const badIssuerToken = jwt.sign(
        { sub: 'USR-001', hospital_id: 'HOSP-001', role: 'STAFF' },
        config.JWT_SECRET,
        { issuer: 'wrong-issuer', audience: 'lifelink-ai-api', expiresIn: '1h' }
      );
      assert.throws(() => {
        jwtService.verifyToken(badIssuerToken);
      }, (err) => {
        assert.equal(err.code, 'INVALID_TOKEN');
        return true;
      });
    });

    test('12. Wrong JWT audience returns 401 INVALID_TOKEN', () => {
      const badAudToken = jwt.sign(
        { sub: 'USR-001', hospital_id: 'HOSP-001', role: 'STAFF' },
        config.JWT_SECRET,
        { issuer: 'lifelink-ai-auth', audience: 'wrong-audience', expiresIn: '1h' }
      );
      assert.throws(() => {
        jwtService.verifyToken(badAudToken);
      }, (err) => {
        assert.equal(err.code, 'INVALID_TOKEN');
        return true;
      });
    });
  });

  // ─── 3. Role Authorization Middleware ────────────────────────────────────

  describe('3. Role-Based Authorization Guard (requireRole)', () => {
    // Create a mini Express app testing requireRole behavior
    const testRoleApp = express();
    testRoleApp.use(express.json());
    testRoleApp.use(require('../src/middleware/auth').authenticate);

    testRoleApp.get('/admin-only', requireRole('HOSPITAL_ADMIN'), (req, res) => {
      res.json({ access: 'granted', role: req.user.role });
    });

    testRoleApp.get('/ops', requireRole('HOSPITAL_ADMIN', 'BLOOD_BANK_STAFF'), (req, res) => {
      res.json({ access: 'granted', role: req.user.role });
    });

    testRoleApp.get('/clinical', requireRole('DOCTOR_REVIEWER'), (req, res) => {
      res.json({ access: 'granted', role: req.user.role });
    });

    testRoleApp.use(require('../src/middleware/errorHandler'));

    test('13. Allowed role accesses protected endpoint successfully', async () => {
      const res = await request(testRoleApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${validAdminToken}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.access, 'granted');
    });

    test('14. Disallowed role receives 403 FORBIDDEN_ROLE', async () => {
      const res = await request(testRoleApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${validStaffToken}`);
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'FORBIDDEN_ROLE');
    });

    test('15. Multiple allowed roles allow both permitted roles', async () => {
      const resAdmin = await request(testRoleApp)
        .get('/ops')
        .set('Authorization', `Bearer ${validAdminToken}`);
      assert.equal(resAdmin.status, 200);

      const resStaff = await request(testRoleApp)
        .get('/ops')
        .set('Authorization', `Bearer ${validStaffToken}`);
      assert.equal(resStaff.status, 200);

      const resDoc = await request(testRoleApp)
        .get('/ops')
        .set('Authorization', `Bearer ${validDoctorToken}`);
      assert.equal(resDoc.status, 403);
    });
  });

  // ─── 4. GET /api/auth/me ──────────────────────────────────────────────────

  describe('4. GET /api/auth/me Profile Route', () => {
    test('16. Authenticated user retrieves latest profile without password_hash', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${validStaffToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.user.user_id, 'USR-STAFF-001');
      assert.equal(res.body.user.name, 'John Staff');
      assert.equal(res.body.user.password_hash, undefined);
    });

    test('17. Inactive user token calling /api/auth/me is rejected with 403', async () => {
      const inactiveToken = jwtService.generateToken(testInactiveUser);
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${inactiveToken}`);

      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'ACCOUNT_INACTIVE');
    });

    test('18. Suspended user token calling /api/auth/me is rejected with 403', async () => {
      const suspendedToken = jwtService.generateToken(testSuspendedUser);
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${suspendedToken}`);

      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'ACCOUNT_SUSPENDED');
    });
  });

  // ─── 5. POST /api/auth/change-password ────────────────────────────────────

  describe('5. POST /api/auth/change-password', () => {
    test('19. Successfully changes password with valid current & new password', async () => {
      const res = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${validStaffToken}`)
        .send({
          current_password: 'Password12345!',
          new_password: 'BrandNewSecurePassword999!'
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.password_hash, undefined);

      // Verify that user password hash was updated
      const isNewMatch = await passwordService.verifyPassword(
        'BrandNewSecurePassword999!',
        testUser.password_hash
      );
      assert.equal(isNewMatch, true);
    });

    test('20. Fails when current password is wrong with 401 INVALID_CREDENTIALS', async () => {
      const res = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${validStaffToken}`)
        .send({
          current_password: 'WrongCurrentPassword!',
          new_password: 'BrandNewSecurePassword999!'
        });

      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
    });

    test('21. Fails when new password is too short (< 8 chars) with 400', async () => {
      const res = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${validStaffToken}`)
        .send({
          current_password: 'BrandNewSecurePassword999!',
          new_password: 'short'
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'PASSWORD_TOO_SHORT');
    });
  });

  // ─── 6. POST /api/auth/logout ─────────────────────────────────────────────

  describe('6. POST /api/auth/logout', () => {
    test('22. Logout returns 200 and success confirmation', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${validStaffToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.message);
    });
  });

});
