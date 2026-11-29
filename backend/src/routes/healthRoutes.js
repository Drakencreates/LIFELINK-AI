const express = require('express');
const router = express.Router();
const fastapiClient = require('../services/fastapiClient');
const { getDBStatus } = require('../config/db');

router.get('/health', async (req, res, next) => {
  let fastapiHealth = { status: 'offline' };
  try {
    fastapiHealth = await fastapiClient.getHealth(req.requestId);
  } catch (err) {
    fastapiHealth = { status: 'unreachable', error: err.message };
  }

  const dbStatus = getDBStatus();

  const isHealthy = fastapiHealth.status === 'ok';
  const statusCode = isHealthy ? 200 : 503;

  res.status(statusCode).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'LifeLink AI Node.js Backend Gateway',
    timestamp: new Date().toISOString(),
    fastapi: fastapiHealth,
    mongodb: {
      connected: dbStatus.connected,
      readyState: dbStatus.readyState
    }
  });
});

router.get('/models', async (req, res, next) => {
  try {
    const modelsMeta = await fastapiClient.getModels(req.requestId);
    res.json(modelsMeta);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
