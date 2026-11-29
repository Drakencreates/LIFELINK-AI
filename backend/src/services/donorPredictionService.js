const fastapiClient = require('./fastapiClient');
const Prediction = require('../models/Prediction');
const { getDBStatus } = require('../config/db');

class DonorPredictionService {
  async predict(inputData, requestId, userId = 'system', hospitalId = 'global') {
    const startTime = Date.now();
    
    // Call FastAPI ML service
    const mlResponse = await fastapiClient.predictDonorReturn(inputData, requestId);
    const latencyMs = Date.now() - startTime;

    // Optional MongoDB persistence
    const dbStatus = getDBStatus();
    if (dbStatus.connected) {
      try {
        await Prediction.create({
          request_id: requestId,
          prediction_type: 'donor_return',
          user_id: userId,
          hospital_id: hospitalId,
          model_name: mlResponse.model?.model_name || 'donor_return_model',
          model_version: mlResponse.model?.model_version || '2.0.0',
          threshold_applied: mlResponse.prediction?.threshold_applied || 0.45,
          input_features: inputData,
          prediction_output: mlResponse.prediction,
          status: 'SUCCESS',
          latency_ms: latencyMs
        });
      } catch (dbErr) {
        console.warn(`[DonorPredictionService] Warning: Failed to persist prediction record to MongoDB: ${dbErr.message}`);
      }
    }

    return {
      request_id: requestId,
      prediction: mlResponse.prediction,
      model: mlResponse.model,
      latency_ms: latencyMs,
      timestamp: mlResponse.timestamp
    };
  }
}

module.exports = new DonorPredictionService();
