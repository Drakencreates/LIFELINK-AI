const mongoose = require('mongoose');

const BloodGroups = Object.freeze([
  'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'
]);

const DonorSchema = new mongoose.Schema(
  {
    donor_id: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    hospital_id: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    full_name: {
      type: String,
      required: true,
      trim: true
    },
    age: {
      type: Number,
      required: true,
      min: [18, 'Donor age must be at least 18'],
      max: [65, 'Donor age cannot exceed 65']
    },
    gender: {
      type: String,
      required: true,
      enum: ['M', 'F', 'O', 'Male', 'Female', 'Other', 'male', 'female', 'other']
    },
    blood_group: {
      type: String,
      required: true,
      enum: BloodGroups
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null
    },
    address: {
      type: String,
      trim: true,
      default: null
    },
    latitude: {
      type: Number,
      default: null
    },
    longitude: {
      type: Number,
      default: null
    },
    previous_donations: {
      type: Number,
      default: 0,
      min: [0, 'Previous donations cannot be negative']
    },
    last_donation_date: {
      type: Date,
      default: null
    },
    consent_recorded: {
      type: Boolean,
      required: true,
      default: true
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'temporarily_deferred'],
      default: 'active'
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

// Compound indexes for multi-tenant isolation and fast lookup
DonorSchema.index({ hospital_id: 1, donor_id: 1 }, { unique: true });
DonorSchema.index({ hospital_id: 1, blood_group: 1 });

DonorSchema.statics.BloodGroups = BloodGroups;

module.exports = mongoose.models.Donor || mongoose.model('Donor', DonorSchema);
