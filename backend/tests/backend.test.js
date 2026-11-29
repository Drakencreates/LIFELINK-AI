const { test, describe, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const fastapiClient = require('../src/services/fastapiClient');

describe('LifeLink AI Node.js Backend API Suite', () => {

  describe('Health and Models Routes', () => {
    test('GET /api/health returns health status and dependencies', async () => {
      // Mock getHealth
      const mockHealth = {
        status: 'ok',
        donor_model_loaded: true,
        demand_model_loaded: true,
        versions: { donor_model: '2.0.0', demand_model: '1.0.0' }
      };
      const origGetHealth = fastapiClient.getHealth;
      fastapiClient.getHealth = async () => mockHealth;

      const res = await request(app).get('/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'ok');
      assert.equal(res.body.fastapi.status, 'ok');
      assert.ok(res.headers['x-request-id']);

      fastapiClient.getHealth = origGetHealth;
    });

    test('GET /api/models proxies metadata from FastAPI', async () => {
      const mockMeta = {
        status: 'ok',
        models: {
          donor_model: { model_version: '2.0.0' },
          demand_model: { model_version: '1.0.0' }
        }
      };
      const origGetModels = fastapiClient.getModels;
      fastapiClient.getModels = async () => mockMeta;

      const res = await request(app).get('/api/models');
      assert.equal(res.status, 200);
      assert.equal(res.body.models.donor_model.model_version, '2.0.0');

      fastapiClient.getModels = origGetModels;
    });
  });

  describe('Donor Prediction Routes & Service Integration', () => {
    test('POST /api/predict/donor-return successfully returns prediction and preserves request_id', async () => {
      const reqId = 'custom-test-trace-id-123';
      const mockFastApiResponse = {
        request_id: reqId,
        prediction: {
          return_probability: 0.74,
          predicted_return: true,
          threshold_applied: 0.45
        },
        model: {
          model_name: 'donor_return_random_forest_v2',
          model_version: '2.0.0'
        },
        timestamp: new Date().toISOString()
      };

      const origPredict = fastapiClient.predictDonorReturn;
      fastapiClient.predictDonorReturn = async (payload, traceId) => {
        assert.equal(traceId, reqId);
        assert.equal(payload.recency, 2.0);
        return mockFastApiResponse;
      };

      const res = await request(app)
        .post('/api/predict/donor-return')
        .set('X-Request-Id', reqId)
        .send({
          recency: 2.0,
          frequency: 5.0,
          time: 20.0
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.request_id, reqId);
      assert.equal(res.headers['x-request-id'], reqId);
      assert.equal(res.body.prediction.return_probability, 0.74);
      assert.equal(res.body.prediction.predicted_return, true);
      assert.equal(res.body.model.model_version, '2.0.0');
      assert.ok(res.body.latency_ms >= 0);

      fastapiClient.predictDonorReturn = origPredict;
    });

    test('POST /api/predict/donor-return rejects missing required fields with 400', async () => {
      const res = await request(app)
        .post('/api/predict/donor-return')
        .send({
          recency: 2.0
          // Missing frequency and time
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_INPUT');
      assert.ok(res.body.error.message.includes('required'));
      assert.ok(res.headers['x-request-id']);
    });
  });

  describe('Demand Forecasting Routes & Service Integration', () => {
    test('POST /api/predict/demand successfully returns forecast across horizons', async () => {
      const reqId = 'demand-trace-001';
      const mockDemandResponse = {
        request_id: reqId,
        forecast: {
          units_requested: 14.5,
          horizon: '7_day',
          expected_mae: 1.4699
        },
        model: {
          model_name: 'demand_forecast_xgboost_v1',
          model_version: '1.0.0'
        },
        timestamp: new Date().toISOString()
      };

      const origPredict = fastapiClient.predictDemand;
      fastapiClient.predictDemand = async (payload, traceId) => {
        assert.equal(traceId, reqId);
        assert.equal(payload.horizon, '7_day');
        return mockDemandResponse;
      };

      const res = await request(app)
        .post('/api/predict/demand')
        .set('X-Request-Id', reqId)
        .send({
          blood_bank_id: 'BB-001',
          blood_group: 'O+',
          component: 'PRBC',
          horizon: '7_day',
          lag_1: 15.0,
          lag_7: 12.0,
          lag_14: 16.0,
          lag_28: 14.0,
          rolling_mean_7: 14.0,
          rolling_mean_14: 13.5,
          rolling_std_7: 1.5
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.request_id, reqId);
      assert.equal(res.body.forecast.units_requested, 14.5);
      assert.equal(res.body.forecast.horizon, '7_day');
      assert.equal(res.body.model.model_version, '1.0.0');

      fastapiClient.predictDemand = origPredict;
    });

    test('POST /api/predict/demand rejects missing lag features with 400', async () => {
      const res = await request(app)
        .post('/api/predict/demand')
        .send({
          blood_bank_id: 'BB-001',
          blood_group: 'O+'
          // Missing lags and rolling stats
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_INPUT');
      assert.ok(res.body.error.message.includes('required'));
    });
  });

  describe('Error Handling, Service Failures & Timeouts', () => {
    test('Handles FastAPI service unavailable with 503 and clean error code', async () => {
      const origPredict = fastapiClient.predictDonorReturn;
      fastapiClient.predictDonorReturn = async () => {
        const err = new Error('ML prediction service is currently unreachable or offline');
        err.statusCode = 503;
        err.code = 'ML_SERVICE_UNAVAILABLE';
        throw err;
      };

      const res = await request(app)
        .post('/api/predict/donor-return')
        .send({
          recency: 2.0,
          frequency: 5.0,
          time: 20.0
        });

      assert.equal(res.status, 503);
      assert.equal(res.body.error.code, 'ML_SERVICE_UNAVAILABLE');
      assert.equal(res.body.error.message, 'ML prediction service is currently unreachable or offline');
      assert.ok(!res.body.stack, 'Stack trace must not be exposed to client');

      fastapiClient.predictDonorReturn = origPredict;
    });

    test('Handles FastAPI timeout with 504 and clean error code', async () => {
      const origPredict = fastapiClient.predictDemand;
      fastapiClient.predictDemand = async () => {
        const err = new Error('ML prediction service timed out after 5000ms');
        err.statusCode = 504;
        err.code = 'ML_SERVICE_TIMEOUT';
        throw err;
      };

      const res = await request(app)
        .post('/api/predict/demand')
        .send({
          lag_1: 1.0, lag_7: 1.0, lag_14: 1.0, lag_28: 1.0,
          rolling_mean_7: 1.0, rolling_mean_14: 1.0, rolling_std_7: 0.0
        });

      assert.equal(res.status, 504);
      assert.equal(res.body.error.code, 'ML_SERVICE_TIMEOUT');
      assert.ok(res.body.error.message.includes('timed out'));

      fastapiClient.predictDemand = origPredict;
    });

    test('Handles FastAPI validation error transformation with 422', async () => {
      const origPredict = fastapiClient.predictDonorReturn;
      fastapiClient.predictDonorReturn = async () => {
        const err = new Error('The request payload failed schema validation');
        err.statusCode = 422;
        err.code = 'VALIDATION_ERROR';
        err.details = [{ field: 'recency_months', message: 'recency cannot exceed time' }];
        throw err;
      };

      const res = await request(app)
        .post('/api/predict/donor-return')
        .send({
          recency: 50.0,
          frequency: 2.0,
          time: 10.0
        });

      assert.equal(res.status, 422);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details);

      fastapiClient.predictDonorReturn = origPredict;
    });

    test('Returns 404 for unknown endpoints with structured error', async () => {
      const res = await request(app).get('/api/unknown-endpoint');
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, 'NOT_FOUND');
    });
  });

});
