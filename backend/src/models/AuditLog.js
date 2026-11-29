const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema(
  {
    request_id: {
      type: String,
      required: true,
      index: true
    },
    endpoint: {
      type: String,
      required: true
    },
    method: {
      type: String,
      required: true
    },
    status_code: {
      type: Number,
      required: true
    },
    latency_ms: {
      type: Number,
      required: true
    },
    error_details: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    user_id: {
      type: String,
      default: 'anonymous'
    },
    hospital_id: {
      type: String,
      default: 'anonymous',
      index: true
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false }
  }
);

AuditLogSchema.index({ hospital_id: 1, created_at: -1 });

module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
