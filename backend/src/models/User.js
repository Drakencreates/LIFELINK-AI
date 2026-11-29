const mongoose = require('mongoose');

const UserRoles = Object.freeze({
  HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
  BLOOD_BANK_STAFF: 'BLOOD_BANK_STAFF',
  DOCTOR_REVIEWER: 'DOCTOR_REVIEWER'
});

const UserSchema = new mongoose.Schema(
  {
    user_id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    hospital_id: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },
    password_hash: {
      type: String,
      required: true
    },
    role: {
      type: String,
      required: true,
      enum: Object.values(UserRoles)
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active'
    },
    last_login_at: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

// Compound index for multi-tenant unique user email per hospital
UserSchema.index({ hospital_id: 1, email: 1 }, { unique: true });

UserSchema.statics.Roles = UserRoles;

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
