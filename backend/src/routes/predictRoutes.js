const express = require('express');
const router = express.Router();
const donorPredictionService = require('../services/donorPredictionService');
const demandPredictionService = require('../services/demandPredictionService');

// POST /api/predict/donor-return
router.post('/donor-return', async (req, res, next) => {
  try {
    const { recency_months, recency, frequency_times, frequency, time_months, time } = req.body;
    
    // Preliminary input validation in Node layer
    const r = recency_months !== undefined ? recency_months : recency;
    const f = frequency_times !== undefined ? frequency_times : frequency;
    const t = time_months !== undefined ? time_months : time;

    if (r === undefined || r === null) {
      const err = new Error("Field 'recency' or 'recency_months' is required");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    if (f === undefined || f === null) {
      const err = new Error("Field 'frequency' or 'frequency_times' is required");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    if (t === undefined || t === null) {
      const err = new Error("Field 'time' or 'time_months' is required");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const result = await donorPredictionService.predict(req.body, req.requestId, req.user?.user_id, req.user?.hospital_id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/predict/demand
router.post('/demand', async (req, res, next) => {
  try {
    const { lag_1, lag_7, lag_14, lag_28, rolling_mean_7, rolling_mean_14, rolling_std_7 } = req.body;

    // Preliminary validation in Node layer
    if (lag_1 === undefined || lag_7 === undefined || lag_14 === undefined || lag_28 === undefined) {
      const err = new Error("Historical lag features (lag_1, lag_7, lag_14, lag_28) are required");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    if (rolling_mean_7 === undefined || rolling_mean_14 === undefined || rolling_std_7 === undefined) {
      const err = new Error("Rolling statistics (rolling_mean_7, rolling_mean_14, rolling_std_7) are required");
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const result = await demandPredictionService.predict(req.body, req.requestId, req.user?.user_id, req.user?.hospital_id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
