import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  Server,
  Cpu,
  Database,
  Droplets,
  RefreshCw,
  ArrowUpRight,
  Bot,
  Sparkles,
  ClipboardCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import Layout from '../Layout';
import api from '../api';
import { useToast } from '../ToastContext';

const BLOOD_GROUPS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];

function StatCard({ icon: Icon, tone, label, value, sub, delayClass }) {
  return (
    <div className={`stat-card ${delayClass || ''}`}>
      <div className="stat-card-top">
        <span className="stat-label">{label}</span>
        <div className={`stat-icon-box ${tone || ''}`}>
          <Icon size={20} />
        </div>
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [health, setHealth] = useState(null);
  const [agentHealth, setAgentHealth] = useState(null);
  const [modelsMeta, setModelsMeta] = useState(null);
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    const [hRes, aRes, mRes, dRes] = await Promise.all([
      api.get('/health').catch((err) => err?.response ? err.response : null),
      api.get('/agents/health').catch(() => null),
      api.get('/models').catch(() => null),
      api.get('/donors', { params: { limit: 200 } }).catch(() => null),
    ]);

    setHealth(hRes?.data || null);
    setAgentHealth(aRes?.data || null);
    setModelsMeta(mRes?.data?.models || null);
    setDonors(dRes?.data?.donors || []);

    setLoading(false);
    setRefreshing(false);
    if (isManual) toast.info('Telemetry synced', 'System health & hospital metrics updated.');
  }, [toast]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  // Compute blood group distribution for Recharts
  const bloodDist = BLOOD_GROUPS.map((bg) => ({
    group: bg,
    count: donors.filter((d) => d.blood_group === bg).length,
  }));

  const activeDonors = donors.filter((d) => d.status === 'active').length;
  const consentedDonors = donors.filter((d) => d.consent_recorded).length;
  const consentPct = donors.length > 0 ? Math.round((consentedDonors / donors.length) * 100) : 0;

  const mlOnline = health?.fastapi?.status === 'ok';
  const dbConnected = !!health?.mongodb?.connected;

  return (
    <Layout title="Executive Overview">
      <div className="section-header">
        <div>
          <h1 className="section-title">Clinical Operations Center</h1>
          <p className="section-sub">
            Live multi-service telemetry, hospital donor distribution, and AI readiness
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => loadDashboard(true)}
          disabled={refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'spinner-icon' : ''} style={refreshing ? { animation: 'spin 0.8s linear infinite' } : {}} />
          {refreshing ? 'Syncing...' : 'Sync Telemetry'}
        </button>
      </div>

      {loading ? (
        <div className="stat-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="stat-card">
              <div className="skeleton" style={{ height: 18, width: '55%' }} />
              <div className="skeleton" style={{ height: 34, width: '70%' }} />
              <div className="skeleton" style={{ height: 14, width: '45%' }} />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="stat-grid">
            <StatCard
              delayClass="stagger-1"
              icon={Server}
              tone={health ? 'success' : 'danger'}
              label="Backend Gateway"
              value={health ? (health.status === 'ok' ? 'Healthy' : 'Degraded') : 'Offline'}
              sub="Node.js / Express Multi-Tenant API"
            />
            <StatCard
              delayClass="stagger-2"
              icon={Cpu}
              tone={mlOnline ? 'secondary' : 'warning'}
              label="ML Inference Engine"
              value={mlOnline ? 'Online' : 'Offline'}
              sub={mlOnline ? 'FastAPI Models Loaded' : 'Start uvicorn on port 8000'}
            />
            <StatCard
              delayClass="stagger-3"
              icon={Database}
              tone={dbConnected ? 'success' : 'warning'}
              label="MongoDB Cluster"
              value={dbConnected ? 'Connected' : 'Degraded'}
              sub={dbConnected ? 'Persistent multi-tenant storage' : 'Running without DB persistence'}
            />
            <StatCard
              delayClass="stagger-4"
              icon={Droplets}
              tone=""
              label="Registered Donors"
              value={donors.length}
              sub={`${activeDonors} active · ${consentPct}% consent verified`}
            />
          </div>

          {/* Analytics Row */}
          <div className="grid-12-10 mb-4 stagger-2">
            {/* Blood Group Distribution Chart */}
            <div className="card card-interactive">
              <div className="card-header">
                <span className="card-title">
                  <Droplets size={17} color="var(--primary)" /> Hospital Donor Blood Group Distribution
                </span>
                <Link to="/donors" className="btn btn-ghost btn-sm">
                  Manage Registry <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="card-body">
                {donors.length === 0 ? (
                  <div className="empty-state" style={{ padding: '36px 16px' }}>
                    <div className="empty-icon-circle"><Droplets size={24} /></div>
                    <div>
                      <strong>No donor records loaded yet</strong>
                      <p className="text-muted text-xs mt-1">
                        Register donors or run the seed script to populate blood group analytics.
                      </p>
                    </div>
                    <Link to="/donors" className="btn btn-primary btn-sm mt-2">
                      Open Donor Registry
                    </Link>
                  </div>
                ) : (
                  <div style={{ width: '100%', height: 250 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={bloodDist} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="group" tick={{ fontSize: 12, fontWeight: 600, fill: '#475569' }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          cursor={{ fill: 'rgba(225, 29, 72, 0.06)' }}
                          contentStyle={{
                            borderRadius: 10, border: '1px solid #e2e8f0',
                            boxShadow: '0 8px 20px rgba(15,23,42,0.1)', fontSize: 13,
                          }}
                        />
                        <Bar dataKey="count" name="Registered Donors" radius={[8, 8, 0, 0]} animationDuration={800}>
                          {bloodDist.map((entry) => (
                            <Cell
                              key={entry.group}
                              fill={entry.group.includes('-') ? '#be123c' : '#e11d48'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* ML Models & Agent Readiness */}
            <div className="card card-interactive">
              <div className="card-header">
                <span className="card-title">
                  <Sparkles size={17} color="var(--secondary)" /> Frozen ML Models & Sub-Agents
                </span>
                <span className="chip">{agentHealth?.agents?.length || 6} Agents</span>
              </div>
              <div className="card-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', borderRadius: 10, background: '#f8fafc', border: '1px solid var(--border)',
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>Donor Return Propensity</div>
                      <div className="text-muted text-xs font-mono">
                        {modelsMeta?.donor_model?.model_name || 'RandomForestClassifier'} · v{health?.fastapi?.versions?.donor_model || '2.0.0'}
                      </div>
                    </div>
                    {health?.fastapi?.donor_model_loaded ? (
                      <span className="badge badge-success"><CheckCircle2 size={12} /> Ready</span>
                    ) : (
                      <span className="badge badge-danger"><XCircle size={12} /> Offline</span>
                    )}
                  </div>

                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', borderRadius: 10, background: '#f8fafc', border: '1px solid var(--border)',
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>Blood Demand Forecast</div>
                      <div className="text-muted text-xs font-mono">
                        {modelsMeta?.demand_model?.model_name || 'GradientBoostingRegressor'} · v{health?.fastapi?.versions?.demand_model || '1.0.0'}
                      </div>
                    </div>
                    {health?.fastapi?.demand_model_loaded ? (
                      <span className="badge badge-success"><CheckCircle2 size={12} /> Ready</span>
                    ) : (
                      <span className="badge badge-danger"><XCircle size={12} /> Offline</span>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  Active Agent Roster
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(agentHealth?.agents || [
                    'OrchestratorAgent',
                    'InventoryIntelligenceAgent',
                    'DemandForecastingAgent',
                    'DonorRecommendationAgent',
                    'EmergencyResponseAgent',
                    'FeedbackEvaluationAgent',
                  ]).map((a) => (
                    <span key={a} className="chip" style={{ fontSize: 11.5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }} />
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Action Tiles */}
          <div className="card stagger-3">
            <div className="card-header">
              <span className="card-title">Clinical Workflows</span>
              {!mlOnline && (
                <span className="badge badge-warning">
                  <AlertTriangle size={12} /> Start FastAPI on port 8000 for live ML predictions
                </span>
              )}
            </div>
            <div className="card-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <Link to="/donors" className="card card-interactive" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div className="stat-icon-box"><Droplets size={20} /></div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>Donor Registry</div>
                    <div className="text-muted text-xs">Register, filter & inspect hospital donors</div>
                  </div>
                </Link>

                <Link to="/predictions" className="card card-interactive" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div className="stat-icon-box secondary"><Sparkles size={20} /></div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>ML Predictions</div>
                    <div className="text-muted text-xs">Return propensity & unit demand forecast</div>
                  </div>
                </Link>

                <Link to="/agents" className="card card-interactive" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div className="stat-icon-box purple"><Bot size={20} /></div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>AI Orchestrator</div>
                    <div className="text-muted text-xs">Run multi-agent analysis & triage</div>
                  </div>
                </Link>

                <Link to="/recommendations" className="card card-interactive" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div className="stat-icon-box success"><ClipboardCheck size={20} /></div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>HITL Governance</div>
                    <div className="text-muted text-xs">Approve, reject or modify AI plans</div>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
