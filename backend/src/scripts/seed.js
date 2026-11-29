const mongoose = require('mongoose');
const config = require('../config');
const Hospital = require('../models/Hospital');
const User = require('../models/User');
const Donor = require('../models/Donor');
const passwordService = require('../services/passwordService');

async function seed() {
  console.log('[LifeLink AI Seed] Connecting to MongoDB...');
  await mongoose.connect(config.MONGODB_URI);

  const hospitalId = 'HOSP-CHD-001';

  // Seed Hospital
  let hospital = await Hospital.findOne({ hospital_id: hospitalId });
  if (!hospital) {
    hospital = await Hospital.create({
      hospital_id: hospitalId,
      name: 'City General Blood Center',
      email: 'contact@citygeneral.org',
      phone: '+1-555-0199',
      address: '100 Medical Center Blvd',
      city: 'Chandigarh',
      state: 'CH',
      status: 'active',
    });
    console.log(`[LifeLink AI Seed] Created hospital: ${hospital.name} (${hospital.hospital_id})`);
  } else {
    console.log(`[LifeLink AI Seed] Hospital ${hospitalId} already exists.`);
  }

  // Seed Admin User
  const defaultPassword = 'Password123!';
  const passwordHash = await passwordService.hashPassword(defaultPassword);

  const users = [
    {
      user_id: 'USR-ADMIN-001',
      hospital_id: hospitalId,
      name: 'Dr. Evelyn Reed (Admin)',
      email: 'admin@citygeneral.org',
      password_hash: passwordHash,
      role: 'HOSPITAL_ADMIN',
      status: 'active',
    },
    {
      user_id: 'USR-STAFF-001',
      hospital_id: hospitalId,
      name: 'Marcus Vance (Staff)',
      email: 'staff@citygeneral.org',
      password_hash: passwordHash,
      role: 'BLOOD_BANK_STAFF',
      status: 'active',
    },
    {
      user_id: 'USR-DOC-001',
      hospital_id: hospitalId,
      name: 'Dr. Sarah Connor (Reviewer)',
      email: 'doctor@citygeneral.org',
      password_hash: passwordHash,
      role: 'DOCTOR_REVIEWER',
      status: 'active',
    },
  ];

  for (const u of users) {
    const existing = await User.findOne({ email: u.email });
    if (!existing) {
      await User.create(u);
      console.log(`[LifeLink AI Seed] Created user: ${u.email} [${u.role}] (Password: ${defaultPassword})`);
    } else {
      console.log(`[LifeLink AI Seed] User ${u.email} already exists.`);
    }
  }

  // Seed initial sample donors
  const donors = [
    {
      donor_id: 'donor_001_seed',
      hospital_id: hospitalId,
      full_name: 'David Miller',
      age: 32,
      gender: 'male',
      blood_group: 'O+',
      phone: '+1-555-4321',
      email: 'david.m@example.com',
      address: '42 Oak Avenue',
      previous_donations: 5,
      last_donation_date: new Date('2026-08-15'),
      consent_recorded: true,
      status: 'active',
    },
    {
      donor_id: 'donor_002_seed',
      hospital_id: hospitalId,
      full_name: 'Elena Rostova',
      age: 27,
      gender: 'female',
      blood_group: 'O-',
      phone: '+1-555-8765',
      email: 'elena.r@example.com',
      address: '15 Maple St',
      previous_donations: 8,
      last_donation_date: new Date('2026-09-01'),
      consent_recorded: true,
      status: 'active',
    },
    {
      donor_id: 'donor_003_seed',
      hospital_id: hospitalId,
      full_name: 'Liam Chen',
      age: 41,
      gender: 'male',
      blood_group: 'A+',
      phone: '+1-555-9812',
      email: 'liam.chen@example.com',
      address: '88 Pine Rd',
      previous_donations: 3,
      last_donation_date: new Date('2026-07-20'),
      consent_recorded: true,
      status: 'active',
    },
  ];

  for (const d of donors) {
    const existing = await Donor.findOne({ donor_id: d.donor_id });
    if (!existing) {
      await Donor.create(d);
      console.log(`[LifeLink AI Seed] Created donor: ${d.full_name} (${d.blood_group})`);
    }
  }

  console.log('\n[LifeLink AI Seed] ✅ Seeding complete!');
  console.log('Login credentials:');
  console.log('  Email:    admin@citygeneral.org');
  console.log('  Password: Password123!');
  console.log('-------------------------------------------');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('[LifeLink AI Seed] Error:', err.message);
  process.exit(1);
});
