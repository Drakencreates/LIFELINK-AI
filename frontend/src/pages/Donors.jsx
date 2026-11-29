import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Droplets,
  UserPlus,
  Search,
  CheckCircle2,
  XCircle,
  Edit3,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Sparkles,
  X,
  ShieldAlert,
  Users,
  HeartHandshake,
} from 'lucide-react';
import Layout from '../Layout';
import api from '../api';
import { useToast } from '../ToastContext';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

function DonorModal({ onClose, onSaved, existing }) {
  const toast = useToast();
  const [form, setForm] = useState(
    existing
      ? {
          full_name: existing.full_name || '',
          age: existing.age ?? '',
          gender: existing.gender || 'male',
          blood_group: existing.blood_group || 'O+',
          phone: existing.phone || '',
          email: existing.email || '',
          address: existing.address || '',
          previous_donations: existing.previous_donations ?? 0,
          last_donation_date: existing.last_donation_date ? existing.last_donation_date.split('T')[0] : '',
          consent_recorded: !!existing.consent_recorded,
          status: existing.status || 'active',
        }
      : {
          full_name: '',
          age: 28,
          gender: 'male',
          blood_group: 'O+',
          phone: '',
          email: '',
          address: '',
          previous_donations: 0,
          last_donation_date: '',
          consent_recorded: true,
          status: 'active',
        }
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = {
        ...form,
        age: form.age === '' ? undefined : Number(form.age),
        previous_donations: Number(form.previous_donations || 0),
        last_donation_date: form.last_donation_date || null,
      };

      if (existing) {
        await api.put(`/donors/${existing.donor_id}`, payload);
        toast.success('Donor updated', `${form.full_name}'s record has been saved.`);
      } else {
        await api.post('/donors', payload);
        toast.success('Donor registered', `${form.full_name} added to hospital registry.`);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Unable to save donor record.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Droplets size={18} color="var(--primary)" />
            {existing ? 'Edit Donor Profile' : 'Register New Donor'}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={save}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  className="form-input"
                  placeholder="Jane Doe"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Age (18–65) *</label>
                <input
                  type="number"
                  className="form-input"
                  min={18}
                  max={65}
                  value={form.age}
                  onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Gender *</label>
                <select
                  className="form-select"
                  value={form.gender}
                  onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Blood Group *</label>
                <select
                  className="form-select"
                  value={form.blood_group}
                  disabled={!!existing}
                  onChange={(e) => setForm((f) => ({ ...f, blood_group: e.target.value }))}
                >
                  {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  className="form-input"
                  placeholder="+1-555-0100"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="donor@example.com"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Previous Donations</label>
                <input
                  type="number"
                  className="form-input"
                  min={0}
                  value={form.previous_donations}
                  onChange={(e) => setForm((f) => ({ ...f, previous_donations: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Last Donation Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={form.last_donation_date}
                  onChange={(e) => setForm((f) => ({ ...f, last_donation_date: e.target.value }))}
                />
              </div>
            </div>

            {existing && (
              <div className="form-group">
                <label className="form-label">Status</label>
                <select
                  className="form-select"
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="deferred">Deferred</option>
                </select>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Address</label>
              <input
                className="form-input"
                placeholder="Street, City"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={!!form.consent_recorded}
                onChange={(e) => setForm((f) => ({ ...f, consent_recorded: e.target.checked }))}
                style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
              />
              <span className="text-sm" style={{ fontWeight: 500 }}>
                Donor contact & behavioral data consent recorded
              </span>
            </label>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <><span className="spinner" /> Saving...</> : existing ? 'Save Changes' : 'Register Donor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DonorDrawer({ donor, onClose, onEdit, onPredict }) {
  if (!donor) return null;

  const lastDate = donor.last_donation_date ? new Date(donor.last_donation_date) : null;

  const handlePredictClick = () => {
    const monthsSince = lastDate
      ? Math.max(0, Math.round((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24 * 30)))
      : 3;
    onPredict(donor, monthsSince);
  };

  return (
    <div className="drawer-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="drawer-panel">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="blood-badge">{donor.blood_group}</span>
            <div>
              <div className="modal-title">{donor.full_name}</div>
              <div className="font-mono text-xs text-muted">{donor.donor_id}</div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="drawer-body">
          <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
            <span className={`badge ${donor.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
              {donor.status}
            </span>
            <span className={`badge ${donor.consent_recorded ? 'badge-info' : 'badge-warning'}`}>
              {donor.consent_recorded ? 'Consent Verified' : 'Consent Pending'}
            </span>
            <span className="chip">{donor.age} yrs · {donor.gender}</span>
          </div>

          <div className="card" style={{ padding: 16, marginBottom: 18, background: '#f8fafc' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
              Contact & Location
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
              <div className="flex items-center gap-2">
                <Phone size={15} color="var(--text-muted)" />
                <span>{donor.phone || 'Not provided'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail size={15} color="var(--text-muted)" />
                <span>{donor.email || 'Not provided'}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={15} color="var(--text-muted)" />
                <span>{donor.address || 'Not provided'}</span>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 16, marginBottom: 18 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
              Donation History
            </div>
            <div className="form-grid">
              <div>
                <div className="text-xs text-muted">Prior Donations</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{donor.previous_donations ?? 0}</div>
              </div>
              <div>
                <div className="text-xs text-muted">Last Donation</div>
                <div className="flex items-center gap-2 mt-1" style={{ fontWeight: 600 }}>
                  <Calendar size={14} color="var(--text-muted)" />
                  {lastDate ? lastDate.toLocaleDateString() : 'Never'}
                </div>
              </div>
            </div>
          </div>

          <div className="alert alert-info" style={{ fontSize: 12.5 }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Behavioral analytics only — medical eligibility must be screened clinically at donation time.
            </span>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-outline" onClick={() => onEdit(donor)}>
            <Edit3 size={15} /> Edit Profile
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePredictClick}
          >
            <Sparkles size={15} /> Predict Return
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Donors() {
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [selectedDonor, setSelectedDonor] = useState(null);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/donors', {
        params: { limit: 200 },
      });
      setDonors(data.donors || []);
    } catch {
      setDonors([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredDonors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donors.filter((d) => {
      if (filter && d.blood_group !== filter) return false;
      if (!q) return true;
      return (
        d.full_name?.toLowerCase().includes(q) ||
        d.email?.toLowerCase().includes(q) ||
        d.phone?.toLowerCase().includes(q) ||
        d.donor_id?.toLowerCase().includes(q)
      );
    });
  }, [donors, filter, search]);

  const totalDonations = useMemo(
    () => donors.reduce((sum, d) => sum + (Number(d.previous_donations) || 0), 0),
    [donors]
  );
  const activeCount = donors.filter((d) => d.status === 'active').length;
  const consentedCount = donors.filter((d) => d.consent_recorded).length;

  const handlePredictJump = (donor, recencyMonths) => {
    const freq = Math.max(1, Number(donor.previous_donations) || 1);
    const timeMonths = Math.max(recencyMonths + 2, freq * 3);
    navigate(`/predictions?recency=${recencyMonths}&frequency=${freq}&time=${timeMonths}&donor=${encodeURIComponent(donor.full_name)}`);
  };

  return (
    <Layout title="Donor Registry">
      <div className="section-header">
        <div>
          <h1 className="section-title">Hospital Donor Management</h1>
          <p className="section-sub">
            Tenant-isolated donor registry with behavioral return propensity links
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModal('new')}>
          <UserPlus size={16} /> Register Donor
        </button>
      </div>

      {/* KPI Strip */}
      <div className="stat-grid">
        <div className="stat-card stagger-1">
          <div className="stat-card-top">
            <span className="stat-label">Total Registry</span>
            <div className="stat-icon-box"><Users size={19} /></div>
          </div>
          <div className="stat-value">{donors.length}</div>
          <div className="stat-sub">Scoped to your hospital tenant</div>
        </div>
        <div className="stat-card stagger-2">
          <div className="stat-card-top">
            <span className="stat-label">Active Donors</span>
            <div className="stat-icon-box success"><CheckCircle2 size={19} /></div>
          </div>
          <div className="stat-value">{activeCount}</div>
          <div className="stat-sub">{donors.length ? Math.round((activeCount / donors.length) * 100) : 0}% of total registry</div>
        </div>
        <div className="stat-card stagger-3">
          <div className="stat-card-top">
            <span className="stat-label">Consent Verified</span>
            <div className="stat-icon-box secondary"><HeartHandshake size={19} /></div>
          </div>
          <div className="stat-value">{consentedCount}</div>
          <div className="stat-sub">Outreach communication cleared</div>
        </div>
        <div className="stat-card stagger-4">
          <div className="stat-card-top">
            <span className="stat-label">Prior Donations</span>
            <div className="stat-icon-box purple"><Droplets size={19} /></div>
          </div>
          <div className="stat-value">{totalDonations}</div>
          <div className="stat-sub">Historical units recorded</div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="card mb-4 stagger-2">
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="input-with-icon" style={{ flex: 1, minWidth: 240 }}>
              <Search size={16} className="input-icon-left" />
              <input
                type="text"
                className="form-input"
                placeholder="Search by donor name, email, phone, or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {(search || filter) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => { setSearch(''); setFilter(''); }}
              >
                Clear Filters
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="text-xs text-muted" style={{ fontWeight: 700, textTransform: 'uppercase', marginRight: 4 }}>
              Blood Group:
            </span>
            <button
              type="button"
              className={`btn btn-sm ${filter === '' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilter('')}
            >
              All ({donors.length})
            </button>
            {BLOOD_GROUPS.map((g) => {
              const count = donors.filter((d) => d.blood_group === g).length;
              return (
                <button
                  key={g}
                  type="button"
                  className={`btn btn-sm ${filter === g ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setFilter(g)}
                >
                  {g} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Registry Table */}
      <div className="card stagger-3">
        {loading ? (
          <div className="loading-state">
            <span className="spinner spinner-dark" style={{ width: 26, height: 26 }} />
            <span>Loading hospital donor registry...</span>
          </div>
        ) : filteredDonors.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon-circle"><Droplets size={26} /></div>
            <div>
              <strong>No matching donors found</strong>
              <p className="text-muted text-xs mt-1">
                {donors.length === 0
                  ? 'Register your first donor to begin tracking behavioral return propensity.'
                  : 'Try clearing the blood group filter or adjusting your search query.'}
              </p>
            </div>
            {donors.length === 0 && (
              <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => setModal('new')}>
                <UserPlus size={14} /> Register First Donor
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Donor Profile</th>
                  <th>Blood Group</th>
                  <th>Demographics</th>
                  <th>Donations</th>
                  <th>Consent</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDonors.map((d) => (
                  <tr
                    key={d.donor_id}
                    onClick={() => setSelectedDonor(d)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{d.full_name}</div>
                      <div className="text-muted text-xs">
                        {d.email || d.phone || d.donor_id}
                      </div>
                    </td>
                    <td><span className="blood-badge">{d.blood_group}</span></td>
                    <td className="text-sm">{d.age} yrs · {d.gender}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{d.previous_donations ?? 0}</span>
                      <span className="text-muted text-xs"> units</span>
                    </td>
                    <td>
                      {d.consent_recorded ? (
                        <span className="badge badge-success"><CheckCircle2 size={12} /> Verified</span>
                      ) : (
                        <span className="badge badge-neutral"><XCircle size={12} /> Pending</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${d.status === 'active' ? 'badge-success' : d.status === 'inactive' ? 'badge-neutral' : 'badge-warning'}`}>
                        {d.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setModal(d)}
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DonorDrawer
        donor={selectedDonor}
        onClose={() => setSelectedDonor(null)}
        onEdit={(d) => { setSelectedDonor(null); setModal(d); }}
        onPredict={handlePredictJump}
      />

      {modal && (
        <DonorModal
          existing={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); }}
        />
      )}
    </Layout>
  );
}
