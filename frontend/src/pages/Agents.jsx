import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Play,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  ArrowRight,
  Layers,
  Database,
  Droplets,
  TrendingUp,
  Siren,
  MessageSquareCode,
} from 'lucide-react';
import Layout from '../Layout';
import api from '../api';
import { useToast } from '../ToastContext';

const REQUEST_TYPES = [
  {
    id: 'full_analysis',
    label: 'Full Hospital Analysis',
    desc: 'Coordinates Inventory, Demand, Donor, and Emergency agents in parallel sequence.',
    agents: ['Inventory', 'Demand', 'Donor', 'Emergency'],
  },
  {
    id: 'inventory_check',
    label: 'Inventory & Demand Audit',
    desc: 'Evaluates stock buffers, expiry risks, and short-term demand spikes.',
    agents: ['Inventory', 'Demand'],
  },
  {
    id: 'donor_outreach',
    label: 'Donor Mobilization',
    desc: 'Scores donor behavioral return propensity (never medical eligibility) for outreach.',
    agents: ['Donor'],
  },
  {
    id: 'emergency_triage',
    label: 'Emergency Triage',
    desc: 'Deterministic priority evaluation for urgent blood component requests.',
    agents: ['Emergency'],
  },
  {
    id: 'feedback',
    label: 'Feedback Evaluation',
    desc: 'Audits outcomes and human review decisions from a previous AgentRun.',
    agents: ['Feedback'],
  },
];

const AGENT_NODES = [
  { key: 'Inventory', full: 'InventoryIntelligenceAgent', icon: Database },
  { key: 'Demand', full: 'DemandForecastingAgent', icon: TrendingUp },
  { key: 'Donor', full: 'DonorRecommendationAgent', icon: Droplets },
  { key: 'Emergency', full: 'EmergencyResponseAgent', icon: Siren },
  { key: 'Feedback', full: 'FeedbackEvaluationAgent', icon: MessageSquareCode },
];

const DEFAULT_SAMPLE_CONTEXT = {
  inventory: [
    { blood_group: 'O-', component: 'PRBC', units_available: 3, days_until_expiry: 4 },
    { blood_group: 'A+', component: 'Platelets', units_available: 9, days_until_expiry: 1 },
  ],
  demand_inputs: [
    {
      blood_bank_id: 'BB-001',
      blood_group: 'O-',
      component: 'PRBC',
      horizon: '7_day',
      lag_1: 12,
      lag_7: 9,
      lag_14: 8,
      lag_28: 7,
      rolling_mean_7: 10.4,
      rolling_mean_14: 9.2,
      rolling_std_7: 1.8,
      current_units: 3,
    },
  ],
  donors: [
    { donor_id: 'donor_sample_01', blood_group: 'O-', recency_months: 2, frequency_times: 6, time_months: 18 },
  ],
};

export default function Agents() {
  const toast = useToast();
  const [requestType, setRequestType] = useState('full_analysis');
  const [useSampleData, setUseSampleData] = useState(true);

  const [emergencyBlood, setEmergencyBlood] = useState('O-');
  const [emergencyUnits, setEmergencyUnits] = useState(4);
  const [emergencyUrgency, setEmergencyUrgency] = useState('CRITICAL');
  const [emergencyComponent, setEmergencyComponent] = useState('PRBC');

  const [evaluateRunId, setEvaluateRunId] = useState('');
  const [feedbackNote, setFeedbackNote] = useState('Allocation verified and units dispatched cleanly');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const [historyRunId, setHistoryRunId] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  const selectedMeta = REQUEST_TYPES.find((t) => t.id === requestType) || REQUEST_TYPES[0];

  const storeRecentHistory = (runData) => {
    try {
      if (runData.agent_run_id) {
        const runs = JSON.parse(localStorage.getItem('ll_recent_runs') || '[]');
        const nextRuns = [
          { id: runData.agent_run_id, type: runData.request_type, status: runData.status, time: new Date().toLocaleTimeString() },
          ...runs.filter((r) => r.id !== runData.agent_run_id),
        ].slice(0, 6);
        localStorage.setItem('ll_recent_runs', JSON.stringify(nextRuns));
      }
      if (Array.isArray(runData.recommendations) && runData.recommendations.length > 0) {
        const recs = JSON.parse(localStorage.getItem('ll_recent_recs') || '[]');
        const additions = runData.recommendations
          .filter((r) => r.recommendation_id)
          .map((r) => ({
            id: r.recommendation_id,
            title: r.title,
            priority: r.priority,
            agent: r.agent_name,
          }));
        const merged = [...additions, ...recs.filter((old) => !additions.some((a) => a.id === old.id))].slice(0, 10);
        localStorage.setItem('ll_recent_recs', JSON.stringify(merged));
      }
    } catch {}
  };

  const runAnalysis = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const context = {};
    if (useSampleData && requestType !== 'feedback') {
      if (selectedMeta.agents.includes('Inventory')) context.inventory = DEFAULT_SAMPLE_CONTEXT.inventory;
      if (selectedMeta.agents.includes('Demand')) context.demand_inputs = DEFAULT_SAMPLE_CONTEXT.demand_inputs;
      if (selectedMeta.agents.includes('Donor')) context.donors = DEFAULT_SAMPLE_CONTEXT.donors;
    }

    if (selectedMeta.agents.includes('Emergency')) {
      context.emergency_request = {
        request_id: `emg_${Date.now()}`,
        blood_group: emergencyBlood,
        units_required: Number(emergencyUnits),
        urgency: emergencyUrgency,
        component: emergencyComponent,
      };
    }

    if (requestType === 'feedback') {
      if (evaluateRunId.trim()) context.evaluate_agent_run_id = evaluateRunId.trim();
      context.outcome = { summary: feedbackNote };
    }

    try {
      const { data } = await api.post('/agents/analyze', {
        request_type: requestType,
        context,
      });
      setResult(data);
      storeRecentHistory(data);
      toast.success(
        'Orchestration finished',
        `${data.recommendations?.length || 0} recommendations generated in ${data.execution_latency_ms}ms.`
      );
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Agent orchestration failed';
      setError(msg);
      toast.error('Orchestration failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const lookupRun = async (e) => {
    e.preventDefault();
    if (!historyRunId.trim()) return;
    setHistoryLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/agents/runs/${historyRunId.trim()}`);
      setResult(data);
      toast.info('AgentRun loaded', data.agent_run_id);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'AgentRun not found in your hospital scope.';
      toast.error('Lookup failed', msg);
    } finally {
      setHistoryLoading(false);
    }
  };

  const getNodeState = (node) => {
    if (result?.sub_agent_runs) {
      const match = result.sub_agent_runs.find((s) => s.agent_name === node.full);
      if (match) return match.status === 'failed' ? 'failed' : 'completed';
    }
    if (selectedMeta.agents.includes(node.key)) return 'targeted';
    return '';
  };

  const recentRuns = (() => {
    try { return JSON.parse(localStorage.getItem('ll_recent_runs') || '[]'); }
    catch { return []; }
  })();

  return (
    <Layout title="AI Multi-Agent Orchestrator">
      <div className="section-header">
        <div>
          <h1 className="section-title">Multi-Agent Clinical Pipeline</h1>
          <p className="section-sub">
            Coordinate specialized safety-bounded agents with mandatory Human-In-The-Loop review
          </p>
        </div>
        {result?.agent_run_id && (
          <span className="chip font-mono">
            <Clock size={13} /> {result.execution_latency_ms}ms · {result.agent_run_id}
          </span>
        )}
      </div>

      {/* Live Topology Strip */}
      <div className="agent-topology stagger-1">
        {AGENT_NODES.map((node) => {
          const Icon = node.icon;
          const state = getNodeState(node);
          return (
            <div key={node.key} className={`agent-node ${state}`}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                <Icon
                  size={20}
                  color={
                    state === 'completed'
                      ? 'var(--success)'
                      : state === 'failed'
                      ? 'var(--danger)'
                      : state === 'targeted'
                      ? 'var(--primary)'
                      : '#94a3b8'
                  }
                />
              </div>
              <div style={{ fontWeight: 700, fontSize: 12.5 }}>{node.key} Agent</div>
              <div className="text-xs text-muted mt-1">
                {state === 'completed'
                  ? 'Executed'
                  : state === 'failed'
                  ? 'Failed'
                  : state === 'targeted'
                  ? 'Selected'
                  : 'Standby'}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid-12-10 stagger-2">
        {/* Left Controls */}
        <div className="card">
          <div className="card-header">
            <span className="card-title"><Layers size={17} color="var(--primary)" /> Orchestrator Configuration</span>
          </div>
          <div className="card-body">
            {error && (
              <div className="alert alert-error">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={runAnalysis}>
              <div className="form-group">
                <label className="form-label">Orchestration Workflow</label>
                <select
                  className="form-select"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value)}
                >
                  {REQUEST_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
                <p className="text-muted text-xs mt-1">{selectedMeta.desc}</p>
              </div>

              {requestType !== 'feedback' && (
                <div
                  style={{
                    padding: 12, borderRadius: 10, background: '#f8fafc',
                    border: '1px solid var(--border)', marginBottom: 16,
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={useSampleData}
                      onChange={(e) => setUseSampleData(e.target.checked)}
                      style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>Attach Clinical Sample Context</div>
                      <div className="text-muted text-xs">
                        Populates critical O- stock, Platelet expiry, lag demand & donor records for rich evaluation.
                      </div>
                    </div>
                  </label>
                </div>
              )}

              {selectedMeta.agents.includes('Emergency') && (
                <div style={{
                  padding: 16, background: 'var(--primary-soft)',
                  border: '1px solid rgba(225, 29, 72, 0.2)', borderRadius: 12, marginBottom: 16,
                }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--primary)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Siren size={15} /> Emergency Triage Parameters
                  </div>
                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">Blood Group</label>
                      <select className="form-select" value={emergencyBlood} onChange={(e) => setEmergencyBlood(e.target.value)}>
                        {['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'].map((g) => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Component</label>
                      <select className="form-select" value={emergencyComponent} onChange={(e) => setEmergencyComponent(e.target.value)}>
                        {['PRBC', 'Whole Blood', 'Platelets', 'FFP'].map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Units Required</label>
                      <input type="number" min="1" max="50" className="form-input" value={emergencyUnits} onChange={(e) => setEmergencyUnits(e.target.value)} />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Urgency</label>
                      <select className="form-select" value={emergencyUrgency} onChange={(e) => setEmergencyUrgency(e.target.value)}>
                        <option value="CRITICAL">CRITICAL (Immediate)</option>
                        <option value="HIGH">HIGH (&lt; 2 hrs)</option>
                        <option value="MEDIUM">MEDIUM (&lt; 6 hrs)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {requestType === 'feedback' && (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid var(--border)', marginBottom: 16 }}>
                  <div className="form-group">
                    <label className="form-label">Prior Agent Run ID (optional)</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      placeholder="run_xxxx or orch_xxxx"
                      value={evaluateRunId}
                      onChange={(e) => setEvaluateRunId(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Observed Clinical Outcome</label>
                    <input
                      type="text"
                      className="form-input"
                      value={feedbackNote}
                      onChange={(e) => setFeedbackNote(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-primary w-full" style={{ padding: '11px 16px' }} disabled={loading}>
                {loading ? <><span className="spinner" /> Orchestrating Agents...</> : <><Play size={16} /> Execute Orchestrator Pipeline</>}
              </button>
            </form>

            {/* Run Lookup */}
            <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
              <div className="form-label mb-3">Inspect Persisted AgentRun (MongoDB)</div>
              <form onSubmit={lookupRun} style={{ display: 'flex', gap: 8 }}>
                <div className="input-with-icon" style={{ flex: 1 }}>
                  <Search size={15} className="input-icon-left" />
                  <input
                    type="text"
                    placeholder="orch_xxxx or run_xxxx"
                    className="form-input font-mono"
                    value={historyRunId}
                    onChange={(e) => setHistoryRunId(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-outline" disabled={historyLoading}>
                  {historyLoading ? '...' : 'Fetch'}
                </button>
              </form>

              {recentRuns.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  {recentRuns.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="btn btn-ghost btn-sm font-mono"
                      style={{ fontSize: 11, border: '1px solid var(--border)' }}
                      onClick={() => setHistoryRunId(r.id)}
                    >
                      {r.type} · {r.id.slice(0, 12)}…
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Execution Stream */}
        <div className="card">
          <div className="card-header">
            <span className="card-title"><Bot size={17} color="var(--purple)" /> Execution Telemetry & Recommendations</span>
            {result?.human_review_required && (
              <span className="badge badge-warning"><ShieldCheck size={12} /> HITL Review Required</span>
            )}
          </div>
          <div className="card-body">
            {loading ? (
              <div className="loading-state">
                <span className="spinner spinner-dark" style={{ width: 26, height: 26 }} />
                <span>Coordinating safety-bounded sub-agents...</span>
              </div>
            ) : !result ? (
              <div className="empty-state">
                <div className="empty-icon-circle"><Bot size={26} /></div>
                <div>
                  <strong>Ready to Orchestrate</strong>
                  <p className="text-muted text-xs mt-1">
                    Select a clinical workflow and launch the pipeline to inspect observations and recommendations.
                  </p>
                </div>
              </div>
            ) : (
              <div style={{ animation: 'slideUp 0.3s ease both' }}>
                <div className="flex justify-between items-center mb-3" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div className="flex items-center gap-2">
                    <span className={`badge ${result.status === 'completed' ? 'badge-success' : result.status === 'degraded' ? 'badge-warning' : 'badge-danger'}`}>
                      {result.status === 'completed' ? <CheckCircle2 size={12} /> : result.status === 'degraded' ? <AlertTriangle size={12} /> : <XCircle size={12} />}
                      {result.status}
                    </span>
                    {typeof result.confidence === 'number' && (
                      <span className="chip">Confidence: {(result.confidence * 100).toFixed(0)}%</span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-muted">{result.agent_run_id}</span>
                </div>

                {/* Observations */}
                {Array.isArray(result.observations) && result.observations.length > 0 && (
                  <div style={{ background: '#f8fafc', padding: 14, borderRadius: 10, border: '1px solid var(--border)', marginBottom: 18 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 8 }}>Agent Observations</div>
                    <ul style={{ paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {result.observations.map((obs, i) => <li key={i}>{obs}</li>)}
                    </ul>
                  </div>
                )}

                {/* Recommendations */}
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                  Generated Recommendations ({result.recommendations?.length || 0})
                </div>

                {!result.recommendations || result.recommendations.length === 0 ? (
                  <div className="text-muted text-sm">No recommendations attached to this view.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {result.recommendations.map((r, idx) => {
                      const isObj = typeof r === 'object' && r !== null;
                      if (!isObj) {
                        return (
                          <div key={r} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="font-mono text-xs">{r}</span>
                            <Link to={`/recommendations?id=${r}`} className="btn btn-outline btn-sm">
                              Review HITL <ArrowRight size={13} />
                            </Link>
                          </div>
                        );
                      }

                      return (
                        <div key={r.recommendation_id || idx} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: '#fff' }}>
                          <div className="flex justify-between items-center" style={{ gap: 8, marginBottom: 6 }}>
                            <span style={{ fontWeight: 700, fontSize: 14 }}>{r.title}</span>
                            <span className={`badge ${r.priority === 'CRITICAL' ? 'badge-danger' : r.priority === 'HIGH' ? 'badge-warning' : 'badge-info'}`}>
                              {r.priority || 'MEDIUM'}
                            </span>
                          </div>
                          <p className="text-sm" style={{ color: 'var(--text-secondary)', marginBottom: 10 }}>
                            {r.recommendation_text || r.text}
                          </p>
                          {Array.isArray(r.action_items) && r.action_items.length > 0 && (
                            <ul style={{ paddingLeft: 18, fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
                              {r.action_items.map((item, j) => <li key={j}>{item}</li>)}
                            </ul>
                          )}
                          <div className="flex justify-between items-center" style={{ paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
                            <span className="chip">{r.agent_name}</span>
                            {r.recommendation_id && (
                              <Link to={`/recommendations?id=${r.recommendation_id}`} className="btn btn-primary btn-sm">
                                Review HITL <ArrowRight size={13} />
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
