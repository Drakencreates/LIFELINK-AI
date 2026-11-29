/**
 * Phase 4.5 — Step 4: Cross-Tenant Isolation Test Suite
 *
 * Verifies that Hospital A's authenticated users cannot access
 * Hospital B's data (donors, recommendations, agent runs, predictions, audit logs).
 *
 * Architecture: No real MongoDB — Mongoose models are stubbed via monkey-patching.
 * JWTs are generated with jwtService to produce real, signed tokens.
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const app = require('../src/app');
const jwtService = require('../src/services/jwtService');

// ─── Fixtures ─────────────────────────────────────────────────────────────

const HOSPITAL_A = 'HOSP-A-001';
const HOSPITAL_B = 'HOSP-B-002';

// Donor fixtures
const DONOR_A = {
  donor_id: 'donor_A_001',
  hospital_id: HOSPITAL_A,
  full_name: 'Alice Donor',
  blood_group: 'A+',
  gender: 'female',
  age: 30,
  status: 'active',
  created_at: new Date(),
  updated_at: new Date(),
};

const DONOR_B = {
  donor_id: 'donor_B_001',
  hospital_id: HOSPITAL_B,
  full_name: 'Bob Donor',
  blood_group: 'O-',
  gender: 'male',
  age: 25,
  status: 'active',
  created_at: new Date(),
  updated_at: new Date(),
};

// AgentRun fixtures
const AGENT_RUN_A = {
  agent_run_id: 'run_A_001',
  hospital_id: HOSPITAL_A,
  agent_name: 'InventoryIntelligenceAgent',
  status: 'completed',
};

const AGENT_RUN_B = {
  agent_run_id: 'run_B_001',
  hospital_id: HOSPITAL_B,
  agent_name: 'DemandForecastingAgent',
  status: 'completed',
};

// Recommendation fixtures
const REC_A = {
  recommendation_id: 'rec_A_001',
  hospital_id: HOSPITAL_A,
  agent_name: 'InventoryIntelligenceAgent',
  status: 'pending_review',
};

const REC_B = {
  recommendation_id: 'rec_B_001',
  hospital_id: HOSPITAL_B,
  agent_name: 'DemandForecastingAgent',
  status: 'pending_review',
};

// ─── Helper: issue JWTs ────────────────────────────────────────────────────

function makeToken(hospital_id, role = 'BLOOD_BANK_STAFF', user_id = 'USR-001') {
  return jwtService.generateToken({ user_id, hospital_id, role });
}

// ─── Stubs ────────────────────────────────────────────────────────────────

let donorFindOneStub = null;
let donorFindStub = null;
let donorCreateStub = null;
let donorCountStub = null;
let agentRunFindOneStub = null;
let recFindOneStub = null;

before(() => {
  const { setMockConnected } = require('../src/config/db');
  setMockConnected(true);

  const Donor = require('../src/models/Donor');
  const AgentRun = require('../src/models/AgentRun');
  const Recommendation = require('../src/models/Recommendation');

  // Stub Donor.findOne — returns donor only if hospital_id matches
  const origDonorFindOne = Donor.findOne.bind(Donor);
  Donor.findOne = function (query) {
    if (donorFindOneStub) return donorFindOneStub(query);
    return {
      select: () => ({
        lean: () => Promise.resolve(
          [DONOR_A, DONOR_B].find(
            (d) => d.donor_id === query.donor_id && d.hospital_id === query.hospital_id
          ) || null
        ),
      }),
    };
  };

  // Stub Donor.find — returns donors scoped to hospital_id
  Donor.find = function (query) {
    if (donorFindStub) return donorFindStub(query);
    const filtered = [DONOR_A, DONOR_B].filter((d) => d.hospital_id === query.hospital_id);
    return {
      select: () => ({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => Promise.resolve(filtered),
            }),
          }),
        }),
      }),
    };
  };

  // Stub Donor.countDocuments
  Donor.countDocuments = function (query) {
    if (donorCountStub) return donorCountStub(query);
    const count = [DONOR_A, DONOR_B].filter((d) => d.hospital_id === query.hospital_id).length;
    return Promise.resolve(count);
  };

  // Stub Donor.create — echo back with donor_id injected
  Donor.create = function (data) {
    if (donorCreateStub) return donorCreateStub(data);
    return Promise.resolve({ ...data });
  };

  // Stub Donor.findOneAndUpdate
  Donor.findOneAndUpdate = function (query, update, opts) {
    const donor = [DONOR_A, DONOR_B].find(
      (d) => d.donor_id === query.donor_id && d.hospital_id === query.hospital_id
    );
    return {
      select: () => ({
        lean: () => Promise.resolve(donor ? { ...donor, ...update.$set } : null),
      }),
    };
  };

  // Stub AgentRun.findOne — returns run only if hospital_id matches
  AgentRun.findOne = function (query) {
    if (agentRunFindOneStub) return agentRunFindOneStub(query);
    return {
      lean: () => Promise.resolve(
        [AGENT_RUN_A, AGENT_RUN_B].find(
          (r) => r.agent_run_id === query.agent_run_id && r.hospital_id === query.hospital_id
        ) || null
      ),
    };
  };

  // Stub Recommendation.findOne — returns rec only if hospital_id matches
  Recommendation.findOne = function (query) {
    if (recFindOneStub) return recFindOneStub(query);
    const rec = [REC_A, REC_B].find(
      (r) => r.recommendation_id === query.recommendation_id && r.hospital_id === query.hospital_id
    ) || null;
    return {
      lean: () => Promise.resolve(rec),
    };
  };
});

after(() => {
  const { setMockConnected } = require('../src/config/db');
  setMockConnected(null);
});

// ─── Test Suite ────────────────────────────────────────────────────────────

describe('Phase 4.5 — Step 4: Cross-Tenant Isolation Suite', () => {

  // ── TC-01: Hospital A can read its own donor ─────────────────────────────
  test('TC-01: Hospital A reads its own donor', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/donors/${DONOR_A.donor_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.donor.donor_id, DONOR_A.donor_id);
    assert.equal(res.body.donor.hospital_id, HOSPITAL_A);
  });

  // ── TC-02: Hospital A cannot read Hospital B's donor (must get 404) ──────
  test('TC-02: Hospital A cannot access Hospital B donor — 404', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/donors/${DONOR_B.donor_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-03: Hospital B cannot read Hospital A's donor ─────────────────────
  test('TC-03: Hospital B cannot access Hospital A donor — 404', async () => {
    const token = makeToken(HOSPITAL_B);
    const res = await request(app)
      .get(`/api/donors/${DONOR_A.donor_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-04: GET /api/donors returns only the caller's hospital donors ──────
  test('TC-04: Hospital A donor list contains only Hospital A donors', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get('/api/donors')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    const hospitalIds = res.body.donors.map((d) => d.hospital_id);
    assert.ok(hospitalIds.every((id) => id === HOSPITAL_A));
    // must not contain Hospital B donor
    assert.ok(!res.body.donors.some((d) => d.donor_id === DONOR_B.donor_id));
  });

  // ── TC-05: GET /api/donors returns only Hospital B donors for Hospital B ──
  test('TC-05: Hospital B donor list contains only Hospital B donors', async () => {
    const token = makeToken(HOSPITAL_B);
    const res = await request(app)
      .get('/api/donors')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    const hospitalIds = res.body.donors.map((d) => d.hospital_id);
    assert.ok(hospitalIds.every((id) => id === HOSPITAL_B));
    assert.ok(!res.body.donors.some((d) => d.donor_id === DONOR_A.donor_id));
  });

  // ── TC-06: Donor creation uses JWT hospital_id, not request body ──────────
  test('TC-06: POST /api/donors ignores hospital_id in body — uses JWT hospital_id', async () => {
    const token = makeToken(HOSPITAL_A);
    let capturedCreate = null;
    donorCreateStub = (data) => {
      capturedCreate = data;
      return Promise.resolve({ ...data });
    };

    await request(app)
      .post('/api/donors')
      .set('Authorization', `Bearer ${token}`)
      .send({
        full_name: 'Test Donor',
        blood_group: 'B+',
        gender: 'male',
        age: 28,
        hospital_id: HOSPITAL_B,  // attacker supplies Hospital B's ID
      });

    donorCreateStub = null;
    // The created record must use JWT hospital_id (Hospital A), not the supplied one
    assert.ok(capturedCreate, 'Donor.create was called');
    assert.equal(capturedCreate.hospital_id, HOSPITAL_A);
    assert.notEqual(capturedCreate.hospital_id, HOSPITAL_B);
  });

  // ── TC-07: Hospital A cannot update Hospital B's donor ───────────────────
  test('TC-07: Hospital A cannot update Hospital B donor — 404', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .put(`/api/donors/${DONOR_B.donor_id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'inactive' });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-08: Hospital A cannot read Hospital B's AgentRun ──────────────────
  test('TC-08: Hospital A cannot access Hospital B AgentRun — 404', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/agents/runs/${AGENT_RUN_B.agent_run_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-09: Hospital A can read its own AgentRun ───────────────────────────
  test('TC-09: Hospital A can access its own AgentRun', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/agents/runs/${AGENT_RUN_A.agent_run_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.agent_run_id, AGENT_RUN_A.agent_run_id);
    assert.equal(res.body.hospital_id, HOSPITAL_A);
  });

  // ── TC-10: Hospital B cannot read Hospital A's AgentRun ──────────────────
  test('TC-10: Hospital B cannot access Hospital A AgentRun — 404', async () => {
    const token = makeToken(HOSPITAL_B);
    const res = await request(app)
      .get(`/api/agents/runs/${AGENT_RUN_A.agent_run_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-11: Hospital A cannot read Hospital B's Recommendation ────────────
  test('TC-11: Hospital A cannot access Hospital B Recommendation — 404', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/recommendations/${REC_B.recommendation_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-12: Hospital A can read its own Recommendation ───────────────────
  test('TC-12: Hospital A can access its own Recommendation', async () => {
    const token = makeToken(HOSPITAL_A);
    const res = await request(app)
      .get(`/api/recommendations/${REC_A.recommendation_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.recommendation_id, REC_A.recommendation_id);
    assert.equal(res.body.hospital_id, HOSPITAL_A);
  });

  // ── TC-13: Hospital B cannot read Hospital A's Recommendation ────────────
  test('TC-13: Hospital B cannot access Hospital A Recommendation — 404', async () => {
    const token = makeToken(HOSPITAL_B);
    const res = await request(app)
      .get(`/api/recommendations/${REC_A.recommendation_id}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  // ── TC-14: Unauthenticated request to donor routes is rejected ────────────
  test('TC-14: Unauthenticated GET /api/donors returns 401', async () => {
    const res = await request(app).get('/api/donors');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  // ── TC-15: Unauthenticated request to agentRun route is rejected ─────────
  test('TC-15: Unauthenticated GET /api/agents/runs/:id returns 401', async () => {
    const res = await request(app).get('/api/agents/runs/run_xyz');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  // ── TC-16: Unauthenticated request to recommendation route is rejected ────
  test('TC-16: Unauthenticated GET /api/recommendations/:id returns 401', async () => {
    const res = await request(app).get('/api/recommendations/rec_xyz');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  // ── TC-17: Unauthenticated POST /api/agents/analyze is rejected ───────────
  test('TC-17: Unauthenticated POST /api/agents/analyze returns 401', async () => {
    const res = await request(app)
      .post('/api/agents/analyze')
      .send({ request_type: 'inventory_check' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  // ── TC-18: Expired token is rejected ────────────────────────────────────
  test('TC-18: Expired JWT returns 401 TOKEN_EXPIRED', async () => {
    const jwt = require('jsonwebtoken');
    const config = require('../src/config');
    const expiredToken = jwt.sign(
      {
        sub: 'USR-001',
        hospital_id: HOSPITAL_A,
        role: 'BLOOD_BANK_STAFF',
        iss: 'lifelink-ai-auth',
        aud: 'lifelink-ai-api',
      },
      config.JWT_SECRET,
      { expiresIn: -1 }  // already expired
    );

    const res = await request(app)
      .get('/api/donors')
      .set('Authorization', `Bearer ${expiredToken}`);

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  // ── TC-19: Tampered token is rejected ────────────────────────────────────
  test('TC-19: Tampered JWT returns 401 INVALID_TOKEN', async () => {
    const token = makeToken(HOSPITAL_A);
    const parts = token.split('.');
    // Tamper the payload
    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: 'USR-001', hospital_id: HOSPITAL_B, role: 'HOSPITAL_ADMIN' })
    ).toString('base64url');
    const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;

    const res = await request(app)
      .get('/api/donors')
      .set('Authorization', `Bearer ${tamperedToken}`);

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_TOKEN');
  });

  // ── TC-20: Cross-tenant review of recommendation is blocked ──────────────
  test('TC-20: Hospital B cannot review Hospital A Recommendation — 404', async () => {
    // Make Recommendation.findOne return null for cross-tenant access
    const Recommendation = require('../src/models/Recommendation');
    const origFindOne = Recommendation.findOne;
    Recommendation.findOne = function (query) {
      // Only return the rec if hospital_id matches
      const rec = [REC_A, REC_B].find(
        (r) => r.recommendation_id === query.recommendation_id && r.hospital_id === query.hospital_id
      ) || null;
      // Fake .save for non-null
      const result = rec ? { ...rec, save: async () => {} } : null;
      return Promise.resolve(result);
    };

    const token = makeToken(HOSPITAL_B);
    const res = await request(app)
      .post(`/api/recommendations/${REC_A.recommendation_id}/review`)
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'approved', comment: 'looks good' });

    Recommendation.findOne = origFindOne;

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

});
