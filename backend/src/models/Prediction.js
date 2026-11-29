const mongoose = require('mongoose');

const PredictionSchema = new mongoose.Schema(
  {
    request_id: {
      type: String,
      required: true,
      index: true
    },
    prediction_type: {
      type: String,
      required: true,
      enum: ['donor_return', 'demand_forecast']
    },
    user_id: {
      type: String,
      default: 'system'
    },
    hospital_id: {
      type: String,
      default: 'global',
      index: true
    },
    model_name: {
      type: String,
      required: true
    },
    model_version: {
      type: String,
      required: true
    },
    threshold_applied: {
      type: Number,
      default: null
    },
    input_features: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    prediction_output: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILED'],
      default: 'SUCCESS'
    },
    latency_ms: {
      type: Number,
      required: true
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

PredictionSchema.index({ hospital_id: 1, request_id: 1 });
PredictionSchema.index({ hospital_id: 1, created_at: -1 });

module.exports = mongoose.models.Prediction || mongoose.model('Prediction', PredictionSchema);
