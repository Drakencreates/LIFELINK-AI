const mongoose = require('mongoose');

const RecommendationSchema = new mongoose.Schema(
  {
    recommendation_id: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    request_id: {
      type: String,
      required: true,
      index: true
    },
    agent_run_id: {
      type: String,
      required: true,
      index: true
    },
    agent_name: {
      type: String,
      required: true
    },
    agent_version: {
      type: String,
      required: true
    },
    type: {
      type: String,
      required: true,
      enum: [
        'INVENTORY_REPLENISHMENT',
        'EMERGENCY_ALLOCATION',
        'DONOR_MOBILIZATION',
        'EXPIRY_MITIGATION',
        'OPERATIONAL_MONITORING'
      ]
    },
    priority: {
      type: String,
      required: true,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
    },
    title: {
      type: String,
      required: true
    },
    recommendation_text: {
      type: String,
      required: true
    },
    action_items: {
      type: [String],
      default: []
    },
    evidence: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    model_references: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    rule_references: {
      type: [String],
      default: []
    },
    confidence: {
      type: Number,
      required: true,
      min: 0.0,
      max: 1.0
    },
    uncertainty: {
      type: [String],
      default: []
    },
    human_review_required: {
      type: Boolean,
      required: true,
      default: true
    },
    status: {
      type: String,
      required: true,
      enum: ['pending_review', 'approved', 'rejected', 'modified', 'auto_applied'],
      default: 'pending_review'
    },
    review_details: {
      reviewer_id: { type: String, default: null },
      reviewed_at: { type: Date, default: null },
      action: { type: String, default: null },
      comment: { type: String, default: null },
      modifications: { type: mongoose.Schema.Types.Mixed, default: null }
    },
    hospital_id: {
      type: String,
      default: 'default',
      index: true
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

RecommendationSchema.index({ hospital_id: 1, recommendation_id: 1 });
RecommendationSchema.index({ hospital_id: 1, status: 1 });
RecommendationSchema.index({ hospital_id: 1, created_at: -1 });

module.exports = mongoose.models.Recommendation || mongoose.model('Recommendation', RecommendationSchema);
