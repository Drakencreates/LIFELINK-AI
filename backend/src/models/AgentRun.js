const mongoose = require('mongoose');

const AgentRunSchema = new mongoose.Schema(
  {
    agent_run_id: {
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
    agent_name: {
      type: String,
      required: true
    },
    agent_version: {
      type: String,
      required: true
    },
    request_type: {
      type: String,
      required: true
    },
    input_references: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    sub_agent_runs: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    tools_called: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    model_calls: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    rules_evaluated: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    observations: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    recommendations: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    confidence: {
      type: Number,
      default: 1.0
    },
    uncertainty: {
      type: [String],
      default: []
    },
    human_review_required: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      enum: ['started', 'completed', 'failed', 'degraded'],
      default: 'completed'
    },
    error_details: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    execution_latency_ms: {
      type: Number,
      required: true
    },
    hospital_id: {
      type: String,
      default: 'default',
      index: true
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false }
  }
);

AgentRunSchema.index({ hospital_id: 1, agent_run_id: 1 });
AgentRunSchema.index({ hospital_id: 1, created_at: -1 });

module.exports = mongoose.models.AgentRun || mongoose.model('AgentRun', AgentRunSchema);
