import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Droplets,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  Bot,
  ArrowRight,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useToast } from '../ToastContext';
import api from '../api';

const DEMO_ACCOUNTS = [
  { label: 'Hospital Admin', email: 'admin@citygeneral.org', role: 'HOSPITAL_ADMIN' },
  { label: 'Blood Bank Staff', email: 'staff@citygeneral.org', role: 'BLOOD_BANK_STAFF' },
  { label: 'Doctor Reviewer', email: 'doctor@citygeneral.org', role: 'DOCTOR_REVIEWER' },
];

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '', hospital_id: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showTenant, setShowTenant] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = { email: form.email.trim(), password: form.password };
      if (form.hospital_id.trim()) payload.hospital_id = form.hospital_id.trim();

      const { data } = await api.post('/auth/login', payload);
      login(data.user, data.token);
      toast.success(`Welcome back, ${data.user.name}`, `Signed into ${data.user.hospital_id}`);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (email) => {
    setForm({ email, password: 'Password123!', hospital_id: 'HOSP-CHD-001' });
    toast.info('Demo credentials loaded', `${email} — click Sign In to continue.`);
  };

  return (
    <div className="auth-page">
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />

      <div className="auth-container">
        {/* Left Atmospheric Brand Panel */}
        <div className="auth-hero">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
              <div
                style={{
                  width: 44, height: 44, borderRadius: 13,
                  background: 'linear-gradient(135deg, #f43f5e, #be123c)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 8px 24px rgba(225, 29, 72, 0.45)',
                }}
              >
                <Droplets size={24} color="#fff" />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 19, letterSpacing: '-0.02em' }}>LifeLink AI</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Blood Bank Intelligence Suite</div>
              </div>
            </div>

            <h1 style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 14 }}>
              Intelligent Clinical Blood Supply Operations.
            </h1>
            <p style={{ color: '#94a3b8', fontSize: 14, lineHeight: 1.65 }}>
              Coordinate hospital blood inventories, forecast surgical demand surges, and orchestrate AI recommendations with strict human-in-the-loop governance.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 36 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ padding: 8, borderRadius: 9, background: 'rgba(255,255,255,0.07)', color: '#fb7185' }}>
                <ShieldCheck size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Strict Multi-Tenant Isolation</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Hospital-scoped JWT authorization & RBAC boundaries</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ padding: 8, borderRadius: 9, background: 'rgba(255,255,255,0.07)', color: '#60a5fa' }}>
                <Sparkles size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>ML Behavioral & Demand Models</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>FastAPI inference for return propensity & unit forecasting</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ padding: 8, borderRadius: 9, background: 'rgba(255,255,255,0.07)', color: '#34d399' }}>
                <Bot size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>5-Agent Clinical Orchestration</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Every critical recommendation verified by human clinicians</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-in Form */}
        <div className="auth-card">
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>
              Hospital Portal Sign In
            </h2>
            <p className="text-muted text-sm mt-1">
              Enter your hospital credentials to access your tenant workspace.
            </p>
          </div>

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={submit}>
            <div className="form-group">
              <label className="form-label">Work Email</label>
              <div className="input-with-icon">
                <Mail size={16} className="input-icon-left" />
                <input
                  type="email"
                  className="form-input"
                  placeholder="admin@citygeneral.org"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <div className="flex justify-between items-center">
                <label className="form-label">Password</label>
                <button
                  type="button"
                  onClick={() => setShowTenant((s) => !s)}
                  style={{ background: 'none', border: 'none', fontSize: 12, color: 'var(--secondary)', fontWeight: 600 }}
                >
                  {showTenant ? 'Hide Hospital ID' : '+ Specify Hospital ID'}
                </button>
              </div>
              <div className="input-with-icon" style={{ position: 'relative' }}>
                <Lock size={16} className="input-icon-left" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: 40 }}
                  placeholder="••••••••••••"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  style={{
                    position: 'absolute', right: 10, background: 'none', border: 'none',
                    color: 'var(--text-muted)', display: 'flex', alignItems: 'center',
                  }}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {showTenant && (
              <div className="form-group" style={{ animation: 'slideUp 0.2s ease both' }}>
                <label className="form-label">Hospital ID (optional)</label>
                <div className="input-with-icon">
                  <Building2 size={16} className="input-icon-left" />
                  <input
                    type="text"
                    className="form-input font-mono"
                    placeholder="HOSP-CHD-001"
                    value={form.hospital_id}
                    onChange={(e) => setForm((f) => ({ ...f, hospital_id: e.target.value }))}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary w-full"
              style={{ padding: '11px 18px', fontSize: 14.5, marginTop: 4 }}
              disabled={loading}
            >
              {loading ? (
                <><span className="spinner" /> Authenticating...</>
              ) : (
                <>Sign in to Workspace <ArrowRight size={16} /></>
              )}
            </button>
          </form>

          {/* Seeded Demo Quick Fill */}
          <div style={{ marginTop: 26, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
              Seeded Demo Accounts (HOSP-CHD-001)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-pill-btn"
                  onClick={() => fillDemo(acc.email)}
                >
                  <span>
                    <strong>{acc.label}</strong> <span className="text-muted">({acc.email})</span>
                  </span>
                  <span className="badge badge-neutral" style={{ fontSize: 10.5 }}>{acc.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
