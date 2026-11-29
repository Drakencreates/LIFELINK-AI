const { randomUUID: uuidv4 } = require('node:crypto');
const AuditLog = require('../models/AuditLog');
const { getDBStatus } = require('../config/db');

const requestTracker = (req, res, next) => {
  const incomingReqId = req.headers['x-request-id'] || req.headers['X-Request-Id'];
  const requestId = incomingReqId || uuidv4();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startTime = Date.now();

  res.on('finish', async () => {
    const latencyMs = Date.now() - startTime;

    // Structured Console Log
    console.log(`[Express] [${requestId}] ${req.method} ${req.originalUrl} -> Status ${res.statusCode} (${latencyMs}ms)`);

    // Persist to MongoDB AuditLog if database connected
    const dbStatus = getDBStatus();
    if (dbStatus.connected && !req.originalUrl.includes('/health')) {
      try {
        await AuditLog.create({
          request_id: requestId,
          endpoint: req.originalUrl,
          method: req.method,
          status_code: res.statusCode,
          latency_ms: latencyMs,
          user_id: req.user?.user_id || 'anonymous',
          hospital_id: req.user?.hospital_id || 'anonymous'
        });
      } catch (err) {
        // Silent fail for non-blocking audit logging
      }
    }
  });

  next();
};

module.exports = requestTracker;
