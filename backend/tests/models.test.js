const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Hospital = require('../src/models/Hospital');
const User = require('../src/models/User');
const Donor = require('../src/models/Donor');

describe('Phase 4.5 — Database Models & Schema Validation Suite', () => {

  describe('Hospital Model Validation', () => {
    test('Validates a correctly formatted hospital document', async () => {
      const doc = new Hospital({
        hospital_id: 'HOSP-CHD-001',
        name: 'City General Hospital',
        email: 'contact@citygeneral.org',
        phone: '+91-172-2756565',
        address: 'Sector 12',
        city: 'Chandigarh',
        state: 'Chandigarh',
        status: 'active'
      });

      await doc.validate();
      assert.equal(doc.hospital_id, 'HOSP-CHD-001');
      assert.equal(doc.status, 'active');
    });

    test('Rejects hospital missing required fields', async () => {
      const doc = new Hospital({});
      await assert.rejects(async () => {
        await doc.validate();
      }, (err) => {
        assert.ok(err.errors.hospital_id, 'hospital_id should be required');
        assert.ok(err.errors.name, 'name should be required');
        assert.ok(err.errors.email, 'email should be required');
        assert.ok(err.errors.phone, 'phone should be required');
        assert.ok(err.errors.city, 'city should be required');
        assert.ok(err.errors.state, 'state should be required');
        return true;
      });
    });

    test('Rejects invalid status enum', async () => {
      const doc = new Hospital({
        hospital_id: 'HOSP-CHD-002',
        name: 'Test Hospital',
        email: 'test@hosp.org',
        phone: '1234567890',
        city: 'Test City',
        state: 'Test State',
        status: 'UNKNOWN_STATUS'
      });
      await assert.rejects(async () => {
        await doc.validate();
      }, (err) => {
        assert.ok(err.errors.status);
        return true;
      });
    });
  });

  describe('User Model Validation', () => {
    test('Validates a correctly formatted user document with allowed role', async () => {
      const doc = new User({
        user_id: 'USR-001',
        hospital_id: 'HOSP-CHD-001',
        name: 'Dr. Sarah Connor',
        email: 'sarah.connor@citygeneral.org',
        password_hash: '$2b$12$e8x...hashed_value',
        role: 'DOCTOR_REVIEWER',
        status: 'active'
      });

      await doc.validate();
      assert.equal(doc.role, 'DOCTOR_REVIEWER');
      assert.equal(doc.email, 'sarah.connor@citygeneral.org');
    });

    test('Rejects user with invalid role', async () => {
      const doc = new User({
        user_id: 'USR-002',
        hospital_id: 'HOSP-CHD-001',
        name: 'Admin',
        email: 'admin@hosp.org',
        password_hash: 'hash123',
        role: 'SUPER_ROOT_ADMIN'
      });

      await assert.rejects(async () => {
        await doc.validate();
      }, (err) => {
        assert.ok(err.errors.role);
        return true;
      });
    });

    test('Accepts all valid UserRoles', async () => {
      const roles = ['HOSPITAL_ADMIN', 'BLOOD_BANK_STAFF', 'DOCTOR_REVIEWER'];
      for (const role of roles) {
        const doc = new User({
          user_id: `USR-${role}`,
          hospital_id: 'HOSP-CHD-001',
          name: 'Staff Member',
          email: `${role.toLowerCase()}@hosp.org`,
          password_hash: 'hashed',
          role
        });
        await doc.validate();
      }
    });

    test('Rejects user missing password_hash', async () => {
      const doc = new User({
        user_id: 'USR-003',
        hospital_id: 'HOSP-CHD-001',
        name: 'No Password User',
        email: 'nopass@hosp.org',
        role: 'BLOOD_BANK_STAFF'
      });
      await assert.rejects(async () => {
        await doc.validate();
      }, (err) => {
        assert.ok(err.errors.password_hash);
        return true;
      });
    });
  });

  describe('Donor Model Validation', () => {
    test('Validates a correctly formatted donor document', async () => {
      const doc = new Donor({
        donor_id: 'DNR-001',
        hospital_id: 'HOSP-CHD-001',
        full_name: 'John Doe',
        age: 32,
        gender: 'M',
        blood_group: 'O-',
        phone: '+91-9876543210',
        email: 'john.doe@example.com',
        latitude: 30.7333,
        longitude: 76.7794,
        previous_donations: 4,
        last_donation_date: new Date('2026-04-15'),
        consent_recorded: true
      });

      await doc.validate();
      assert.equal(doc.blood_group, 'O-');
      assert.equal(doc.age, 32);
    });

    test('Rejects donor younger than 18 or older than 65', async () => {
      const tooYoung = new Donor({
        donor_id: 'DNR-002',
        hospital_id: 'HOSP-CHD-001',
        full_name: 'Young Donor',
        age: 16,
        gender: 'M',
        blood_group: 'A+',
        phone: '1234567890'
      });
      await assert.rejects(async () => {
        await tooYoung.validate();
      }, (err) => {
        assert.ok(err.errors.age);
        return true;
      });

      const tooOld = new Donor({
        donor_id: 'DNR-003',
        hospital_id: 'HOSP-CHD-001',
        full_name: 'Elderly Donor',
        age: 72,
        gender: 'M',
        blood_group: 'A+',
        phone: '1234567890'
      });
      await assert.rejects(async () => {
        await tooOld.validate();
      }, (err) => {
        assert.ok(err.errors.age);
        return true;
      });
    });

    test('Rejects invalid blood group', async () => {
      const doc = new Donor({
        donor_id: 'DNR-004',
        hospital_id: 'HOSP-CHD-001',
        full_name: 'Invalid Blood Donor',
        age: 25,
        gender: 'F',
        blood_group: 'C_POSITIVE',
        phone: '1234567890'
      });
      await assert.rejects(async () => {
        await doc.validate();
      }, (err) => {
        assert.ok(err.errors.blood_group);
        return true;
      });
    });

    test('Accepts all 8 standard ABO/Rh blood groups', async () => {
      const groups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      for (const bg of groups) {
        const doc = new Donor({
          donor_id: `DNR-${bg}`,
          hospital_id: 'HOSP-CHD-001',
          full_name: `Donor ${bg}`,
          age: 28,
          gender: 'F',
          blood_group: bg,
          phone: '1234567890'
        });
        await doc.validate();
      }
    });
  });

});
