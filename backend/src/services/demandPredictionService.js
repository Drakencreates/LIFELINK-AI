const fastapiClient = require('./fastapiClient');
const Prediction = require('../models/Prediction');
const { getDBStatus } = require('../config/db');

class DemandPredictionService {
  async predict(inputData, requestId, userId = 'system', hospitalId = 'global') {
    const startTime = Date.now();

    // Call FastAPI ML service
    const mlResponse = await fastapiClient.predictDemand(inputData, requestId);
    const latencyMs = Date.now() - startTime;

    // Optional MongoDB persistence
    const dbStatus = getDBStatus();
    if (dbStatus.connected) {
      try {
        await Prediction.create({
          request_id: requestId,
          prediction_type: 'demand_forecast',
          user_id: userId,
          hospital_id: hospitalId,
          model_name: mlResponse.model?.model_name || 'demand_forecast_model',
          model_version: mlResponse.model?.model_version || '1.0.0',
          threshold_applied: null,
          input_features: inputData,
          prediction_output: mlResponse.forecast,
          status: 'SUCCESS',
          latency_ms: latencyMs
        });
      } catch (dbErr) {
        console.warn(`[DemandPredictionService] Warning: Failed to persist prediction record to MongoDB: ${dbErr.message}`);
      }
    }

    return {
      request_id: requestId,
      forecast: mlResponse.forecast,
      model: mlResponse.model,
      latency_ms: latencyMs,
      timestamp: mlResponse.timestamp
    };
  }
}

module.exports = new DemandPredictionService();
