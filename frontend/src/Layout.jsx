import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Droplets,
  Sparkles,
  Bot,
  ClipboardCheck,
  LogOut,
  KeyRound,
  Building2,
  Activity,
  LayoutGrid,
  ChevronDown,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from './api';

const NAV = [
  {
    label: 'Overview',
    path: '/',
    icon: LayoutDashboard,
    desc: 'Live service health, blood group telemetry & quick launch',
  },
  {
    label: 'Donor Registry',
    path: '/donors',
    icon: Droplets,
    desc: 'Tenant-scoped donor directory, filters & return links',
  },
  {
    label: 'ML Predictions',
    path: '/predictions',
    icon: Sparkles,
    desc: 'Behavioral return gauges & demand forecast charts',
  },
  {
    label: 'AI Agents',
    path: '/agents',
    icon: Bot,
    desc: '5-agent orchestration pipeline & emergency triage',
  },
  {
    label: 'HITL Review',
    path: '/recommendations',
    icon: ClipboardCheck,
    desc: 'Approve, modify, or reject AI clinical recommendations',
  },
];

function ChangePasswordModal({ onClose }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password !== form.confirm) {
      setError('New passwords do not match.');
      return;
    }
    if (form.new_password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/change-password', {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      toast.success('Password updated', 'Your credentials have been updated securely.');
      onClose();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <span className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={18} color="var(--primary)" /> Change Account Password
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Current Password</label>
              <input
                type="password"
                className="form-input"
                value={form.current_password}
                onChange={(e) => setForm((f) => ({ ...f, current_password: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                type="password"
                className="form-input"
                placeholder="Minimum 8 characters"
                value={form.new_password}
                onChange={(e) => setForm((f) => ({ ...f, new_password: e.target.value }))}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                className="form-input"
                value={form.confirm}
                onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                required
              />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <><span className="spinner" /> Updating...</> : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Layout({ children, title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [sysOnline, setSysOnline] = useState(null);

  const workspaceRef = useRef(null);
  const accountRef = useRef(null);

  // Close popups on route change
  useEffect(() => {
    setWorkspaceOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  // Close popups on Escape or click outside
  useEffect(() => {
    const handleOutside = (e) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target)) {
        setWorkspaceOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setWorkspaceOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/health')
      .then((res) => active && setSysOnline(res.data?.status === 'ok' ? 'ok' : 'degraded'))
      .catch(() => active && setSysOnline('offline'));
    return () => { active = false; };
  }, []);

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    logout();
    toast.info('Signed out', 'Session cleared securely.');
    navigate('/login');
  };

  const initials = user?.name
    ?.split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'LL';

  return (
    <div className="app-shell">
      <div className="main-content">
        {/* Upper Menu Bar */}
        <header className="topbar">
          <div className="topbar-left">
            <Link to="/" className="brand-link">
              <div className="brand-logo-icon">
                <Droplets size={19} strokeWidth={2.4} />
              </div>
              <div>
                <div className="brand-title">LifeLink AI</div>
                <div className="brand-sub">Clinical Platform</div>
              </div>
            </Link>

            {/* Pop-up Workspace Launcher */}
            <div className="workspace-popover-wrap" ref={workspaceRef}>
              <button
                type="button"
                className={`workspace-trigger${workspaceOpen ? ' open' : ''}`}
                onClick={() => {
                  setWorkspaceOpen((o) => !o);
                  setAccountOpen(false);
                }}
                aria-expanded={workspaceOpen}
              >
                <LayoutGrid size={15} color="#fb7185" />
                <span>Workspace</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: workspaceOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {workspaceOpen && (
                <div className="workspace-popover" role="menu">
                  <div className="workspace-popover-header">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text)' }}>
                        Clinical Workspace
                      </div>
                      <div className="text-xs text-muted">
                        Switch between modules in {user?.hospital_id || 'your hospital'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setWorkspaceOpen(false)}
                      aria-label="Close workspace menu"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="workspace-grid">
                    {NAV.map((item) => {
                      const Icon = item.icon;
                      const isActive =
                        item.path === '/'
                          ? location.pathname === '/'
                          : location.pathname.startsWith(item.path);
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={`workspace-tile${isActive ? ' active' : ''}`}
                          onClick={() => setWorkspaceOpen(false)}
                        >
                          <div className="workspace-tile-icon">
                            <Icon size={18} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>
                              {item.label}
                            </div>
                            <div className="text-xs text-muted" style={{ marginTop: 2, lineHeight: 1.35 }}>
                              {item.desc}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Upper Inline Workspace Strip (Desktop) */}
            <nav className="topbar-nav-strip" aria-label="Workspace Navigation">
              {NAV.map((n) => {
                const Icon = n.icon;
                return (
                  <NavLink
                    key={n.path}
                    to={n.path}
                    end={n.path === '/'}
                    className={({ isActive }) => `top-nav-link${isActive ? ' active' : ''}`}
                  >
                    <Icon size={15} strokeWidth={2.1} />
                    <span>{n.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="topbar-actions">
            <div className="status-pill" title="Backend & ML Inference Heartbeat">
              <span className={`pulse-dot ${sysOnline === 'ok' ? '' : sysOnline === 'degraded' ? 'warning' : 'danger'}`} />
              <Activity size={13} />
              <span>
                {sysOnline === 'ok'
                  ? 'Services Online'
                  : sysOnline === 'degraded'
                  ? 'Degraded Mode'
                  : sysOnline === 'offline'
                  ? 'Gateway Offline'
                  : 'Checking...'}
              </span>
            </div>

            {/* Account & Tenant Popover */}
            <div className="workspace-popover-wrap" ref={accountRef}>
              <button
                type="button"
                className="account-trigger"
                onClick={() => {
                  setAccountOpen((o) => !o);
                  setWorkspaceOpen(false);
                }}
                aria-expanded={accountOpen}
              >
                <div className="user-avatar">{initials}</div>
                <span className="font-mono" style={{ fontSize: 12 }}>
                  {user?.hospital_id || 'TENANT'}
                </span>
                <ChevronDown
                  size={13}
                  color="#94a3b8"
                  style={{
                    transform: accountOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {accountOpen && (
                <div className="account-popover">
                  <div style={{ padding: '6px 8px 12px', borderBottom: '1px solid var(--border)', marginBottom: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
                      {user?.name || 'Clinician'}
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                      {user?.role?.replace(/_/g, ' ') || 'STAFF'}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8 }} className="chip">
                      <Building2 size={12} color="var(--primary)" />
                      <span className="font-mono">{user?.hospital_id || 'TENANT'}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="account-menu-btn"
                    onClick={() => {
                      setAccountOpen(false);
                      setShowPwdModal(true);
                    }}
                  >
                    <KeyRound size={15} color="var(--secondary)" /> Change Password
                  </button>
                  <button
                    type="button"
                    className="account-menu-btn danger"
                    onClick={handleLogout}
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Context Bar */}
        <div className="page-context-bar">
          <div className="flex items-center gap-2">
            <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Workspace</span>
            <span>/</span>
            <span style={{ fontWeight: 600, color: 'var(--primary)' }}>{title}</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={14} color="var(--success)" />
            <span>Tenant-isolated session · {user?.name}</span>
          </div>
        </div>

        <main key={location.pathname} className="page page-transition">
          {children}
        </main>
      </div>

      {showPwdModal && <ChangePasswordModal onClose={() => setShowPwdModal(false)} />}
    </div>
  );
}
