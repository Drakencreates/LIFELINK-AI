import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Sparkles,
  TrendingUp,
  Droplets,
  Gauge,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sliders,
  History,
} from 'lucide-react';
import Layout from '../Layout';
import api from '../api';
import { useToast } from '../ToastContext';

const BLOOD_BANKS = ['BB-001', 'BB-002', 'BB-003', 'BB-004'];
const BLOOD_GROUPS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];
const COMPONENTS = ['Whole Blood', 'PRBC', 'Platelets', 'FFP'];
const HORIZONS = [
  { value: '1_day', label: '1-Day Horizon' },
  { value: '7_day', label: '7-Day Horizon' },
  { value: '14_day', label: '14-Day Horizon' },
  { value: '30_day', label: '30-Day Horizon' },
];

function ProbabilityGauge({ probability, threshold, predictedReturn }) {
  const pct = Math.min(100, Math.max(0, probability * 100));
  const radius = 84;
  const circumference = Math.PI * radius; // semi-circle arc
  const dashOffset = circumference - (pct / 100) * circumference;

  const color = predictedReturn ? '#059669' : '#e11d48';
  const threshAngle = -90 + threshold * 180;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 0 8px' }}>
      <div style={{ position: 'relative', width: 220, height: 130 }}>
        <svg viewBox="0 0 220 130" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
          <defs>
            <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={predictedReturn ? '#34d399' : '#fb7185'} />
              <stop offset="100%" stopColor={color} />
            </linearGradient>
          </defs>
          {/* Background Track */}
          <path
            d="M 26 112 A 84 84 0 0 1 194 112"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Animated Progress Arc */}
          <path
            d="M 26 112 A 84 84 0 0 1 194 112"
            fill="none"
            stroke="url(#gaugeGrad)"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 0.85s cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
          {/* Threshold Needle Tick */}
          <g transform={`translate(110, 112) rotate(${threshAngle})`}>
            <line x1="0" y1="-72" x2="0" y2="-96" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </svg>

        <div style={{
          position: 'absolute', bottom: 8, left: 0, right: 0,
          textAlign: 'center',
        }}>
          <div style={{
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 34, fontWeight: 800, color: 'var(--text)', lineHeight: 1,
          }}>
            {pct.toFixed(1)}%
          </div>
          <div className="text-xs text-muted mt-1">
            Threshold: {(threshold * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      <span className={`badge ${predictedReturn ? 'badge-success' : 'badge-danger'} mt-2`} style={{ padding: '5px 14px', fontSize: 12.5 }}>
        {predictedReturn ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
        {predictedReturn ? 'Likely to Return' : 'Low Return Propensity'}
      </span>
    </div>
  );
}

export default function Predictions() {
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState('donor');

  // Donor form
  const [donorForm, setDonorForm] = useState({
    recency_months: 2,
    frequency_times: 6,
    time_months: 24,
    monetary_cc: 1500,
  });
  const [donorNameBadge, setDonorNameBadge] = useState('');
  const [donorResult, setDonorResult] = useState(null);
  const [donorLoading, setDonorLoading] = useState(false);
  const [donorError, setDonorError] = useState('');

  // Demand form
  const [demandForm, setDemandForm] = useState({
    blood_bank_id: 'BB-001',
    blood_group: 'O+',
    component: 'Whole Blood',
    horizon: '7_day',
    date: new Date().toISOString().split('T')[0],
    lag_1: 14,
    lag_7: 12,
    lag_14: 15,
    lag_28: 11,
    rolling_mean_7: 13.2,
    rolling_mean_14: 12.8,
    rolling_std_7: 2.1,
  });
  const [demandResult, setDemandResult] = useState(null);
  const [demandLoading, setDemandLoading] = useState(false);
  const [demandError, setDemandError] = useState('');

  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ll_pred_history') || '[]'); }
    catch { return []; }
  });

  useEffect(() => {
    const r = searchParams.get('recency');
    const f = searchParams.get('frequency');
    const t = searchParams.get('time');
    const donorName = searchParams.get('donor');
    if (r !== null && f !== null && t !== null) {
      const recency = Number(r);
      const freq = Number(f);
      const time = Math.max(recency, Number(t));
      setDonorForm({
        recency_months: recency,
        frequency_times: freq,
        time_months: time,
        monetary_cc: freq * 250,
      });
      if (donorName) setDonorNameBadge(donorName);
      setTab('donor');
    }
  }, [searchParams]);

  const recordHistory = (entry) => {
    const next = [entry, ...history].slice(0, 6);
    setHistory(next);
    localStorage.setItem('ll_pred_history', JSON.stringify(next));
  };

  const applyDonorPreset = (preset) => {
    setDonorNameBadge('');
    setDonorError('');
    setDonorForm(preset.values);
    toast.info(`Preset applied: ${preset.label}`);
  };

  const applyDemandPreset = (preset) => {
    setDemandError('');
    setDemandForm((prev) => ({ ...prev, ...preset.values }));
    toast.info(`Scenario applied: ${preset.label}`);
  };

  const submitDonor = async (e) => {
    e.preventDefault();
    const r = Number(donorForm.recency_months);
    const f = Number(donorForm.frequency_times);
    const t = Number(donorForm.time_months);
    const m = Number(donorForm.monetary_cc || f * 250);

    if (r > t) {
      setDonorError(`Invalid timeline: Recency (${r}m) cannot exceed Time since first donation (${t}m).`);
      return;
    }

    setDonorLoading(true);
    setDonorError('');
    try {
      const { data } = await api.post('/predict/donor-return', {
        recency_months: r,
        frequency_times: f,
        time_months: t,
        monetary_cc: m,
      });
      setDonorResult(data);
      recordHistory({
        type: 'Donor Return',
        summary: `${(data.prediction.return_probability * 100).toFixed(1)}% (${data.prediction.predicted_return ? 'Return' : 'Unlikely'})`,
        latency: data.latency_ms,
        time: new Date().toLocaleTimeString(),
      });
      toast.success('Prediction complete', `Return probability: ${(data.prediction.return_probability * 100).toFixed(1)}%`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Donor prediction failed';
      setDonorError(msg);
      toast.error('Prediction failed', msg);
    } finally {
      setDonorLoading(false);
    }
  };

  const submitDemand = async (e) => {
    e.preventDefault();
    setDemandLoading(true);
    setDemandError('');
    try {
      const payload = {
        blood_bank_id: demandForm.blood_bank_id,
        blood_group: demandForm.blood_group,
        component: demandForm.component,
        horizon: demandForm.horizon,
        date: demandForm.date || undefined,
        lag_1: Number(demandForm.lag_1),
        lag_7: Number(demandForm.lag_7),
        lag_14: Number(demandForm.lag_14),
        lag_28: Number(demandForm.lag_28),
        rolling_mean_7: Number(demandForm.rolling_mean_7),
        rolling_mean_14: Number(demandForm.rolling_mean_14),
        rolling_std_7: Number(demandForm.rolling_std_7),
      };
      const { data } = await api.post('/predict/demand', payload);
      setDemandResult(data);
      recordHistory({
        type: `Demand (${demandForm.blood_group})`,
        summary: `${Number(data.forecast.units_requested).toFixed(1)} units (${demandForm.horizon})`,
        latency: data.latency_ms,
        time: new Date().toLocaleTimeString(),
      });
      toast.success('Demand forecast ready', `Projected ${Number(data.forecast.units_requested).toFixed(1)} units for ${demandForm.blood_group}`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Demand forecast failed';
      setDemandError(msg);
      toast.error('Forecast failed', msg);
    } finally {
      setDemandLoading(false);
    }
  };

  const demandChartData = demandResult
    ? [
        { label: 't - 28d', units: Number(demandForm.lag_28) },
        { label: 't - 14d', units: Number(demandForm.lag_14) },
        { label: 't - 7d', units: Number(demandForm.lag_7) },
        { label: 't - 1d', units: Number(demandForm.lag_1) },
        { label: 'Forecast', units: Number(demandResult.forecast?.units_requested || 0) },
      ]
    : [];

  return (
    <Layout title="ML Inference Studio">
      <div className="section-header">
        <div>
          <h1 className="section-title">Machine Learning Inference Studio</h1>
          <p className="section-sub">
            Real-time FastAPI inference for behavioral donor return propensity and demand forecasting
          </p>
        </div>
        {donorNameBadge && (
          <span className="badge badge-info" style={{ padding: '6px 12px' }}>
            <Droplets size={13} /> Loaded profile: {donorNameBadge}
          </span>
        )}
      </div>

      {/* Segmented Tabs */}
      <div className="tabs-pill">
        <button
          type="button"
          className={`tab-pill-btn ${tab === 'donor' ? 'active' : ''}`}
          onClick={() => setTab('donor')}
        >
          <Gauge size={16} /> Donor Return Propensity
        </button>
        <button
          type="button"
          className={`tab-pill-btn ${tab === 'demand' ? 'active' : ''}`}
          onClick={() => setTab('demand')}
        >
          <TrendingUp size={16} /> Blood Demand Forecasting
        </button>
      </div>

      {tab === 'donor' && (
        <div className="grid-12-10 stagger-1">
          <div className="card">
            <div className="card-header">
              <span className="card-title"><Sliders size={17} color="var(--primary)" /> RFM Behavioral Parameters</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { label: 'Loyal', values: { recency_months: 2, frequency_times: 8, time_months: 30, monetary_cc: 2000 } },
                  { label: 'At-Risk', values: { recency_months: 14, frequency_times: 2, time_months: 22, monetary_cc: 500 } },
                  { label: 'New', values: { recency_months: 1, frequency_times: 1, time_months: 2, monetary_cc: 250 } },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => applyDonorPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="card-body">
              {donorError && (
                <div className="alert alert-error">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{donorError}</span>
                </div>
              )}

              <form onSubmit={submitDonor}>
                <div className="form-group">
                  <div className="flex justify-between items-center">
                    <label className="form-label">Recency (months since last donation)</label>
                    <span className="font-mono text-xs" style={{ fontWeight: 700 }}>{donorForm.recency_months} mo</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="48"
                    step="0.5"
                    className="range-slider"
                    value={donorForm.recency_months}
                    onChange={(e) => setDonorForm((f) => ({ ...f, recency_months: Number(e.target.value) }))}
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="form-input mt-1"
                    value={donorForm.recency_months}
                    onChange={(e) => setDonorForm((f) => ({ ...f, recency_months: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Frequency (total donations)</label>
                    <input
                      type="number"
                      min="1"
                      className="form-input"
                      value={donorForm.frequency_times}
                      onChange={(e) => {
                        const freq = e.target.value;
                        setDonorForm((f) => ({ ...f, frequency_times: freq, monetary_cc: Number(freq || 1) * 250 }));
                      }}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Time (months since first donation)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      className="form-input"
                      value={donorForm.time_months}
                      onChange={(e) => setDonorForm((f) => ({ ...f, time_months: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Total Volume Donated (cc)</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    value={donorForm.monetary_cc}
                    onChange={(e) => setDonorForm((f) => ({ ...f, monetary_cc: e.target.value }))}
                  />
                </div>

                <button type="submit" className="btn btn-primary w-full" style={{ padding: '11px 16px' }} disabled={donorLoading}>
                  {donorLoading ? <><span className="spinner" /> Computing Propensity...</> : <><Sparkles size={16} /> Predict Donor Return</>}
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="card-title"><Gauge size={17} color="var(--success)" /> Inference Result</span>
              {donorResult?.latency_ms !== undefined && (
                <span className="chip font-mono"><Clock size={12} /> {donorResult.latency_ms}ms</span>
              )}
            </div>
            <div className="card-body">
              {donorResult?.prediction ? (
                <div style={{ animation: 'slideUp 0.3s ease both' }}>
                  <ProbabilityGauge
                    probability={donorResult.prediction.return_probability}
                    threshold={donorResult.prediction.threshold_applied ?? 0.45}
                    predictedReturn={donorResult.prediction.predicted_return}
                  />

                  <table style={{ marginTop: 18 }}>
                    <tbody>
                      <tr>
                        <td className="text-muted">Model Artifact</td>
                        <td className="font-mono text-xs">{donorResult.model?.model_name || 'RandomForestClassifier'}</td>
                      </tr>
                      <tr>
                        <td className="text-muted">Version</td>
                        <td><span className="badge badge-info">v{donorResult.model?.model_version || '2.0.0'}</span></td>
                      </tr>
                      <tr>
                        <td className="text-muted">Request ID</td>
                        <td className="font-mono text-xs" style={{ wordBreak: 'break-all' }}>{donorResult.request_id}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon-circle"><Gauge size={26} /></div>
                  <div>
                    <strong>Awaiting Behavioral Features</strong>
                    <p className="text-muted text-xs mt-1">
                      Adjust the RFM sliders or pick a preset to score behavioral return propensity.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'demand' && (
        <div className="grid-12-10 stagger-1">
          <div className="card">
            <div className="card-header">
              <span className="card-title"><Sliders size={17} color="var(--secondary)" /> Historical Lag & Context</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  {
                    label: 'Steady',
                    values: { blood_group: 'O+', component: 'Whole Blood', horizon: '7_day', lag_1: 14, lag_7: 12, lag_14: 15, lag_28: 11, rolling_mean_7: 13.2, rolling_mean_14: 12.8, rolling_std_7: 2.1 },
                  },
                  {
                    label: 'Trauma Surge',
                    values: { blood_group: 'O-', component: 'PRBC', horizon: '1_day', lag_1: 28, lag_7: 19, lag_14: 16, lag_28: 14, rolling_mean_7: 22.5, rolling_mean_14: 19.0, rolling_std_7: 4.8 },
                  },
                  {
                    label: 'Platelet Peak',
                    values: { blood_group: 'A+', component: 'Platelets', horizon: '14_day', lag_1: 20, lag_7: 18, lag_14: 17, lag_28: 15, rolling_mean_7: 18.4, rolling_mean_14: 17.2, rolling_std_7: 2.9 },
                  },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => applyDemandPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="card-body">
              {demandError && (
                <div className="alert alert-error">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{demandError}</span>
                </div>
              )}
              <form onSubmit={submitDemand}>
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Blood Bank Facility</label>
                    <select
                      className="form-select"
                      value={demandForm.blood_bank_id}
                      onChange={(e) => setDemandForm((f) => ({ ...f, blood_bank_id: e.target.value }))}
                    >
                      {BLOOD_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Blood Group</label>
                    <select
                      className="form-select"
                      value={demandForm.blood_group}
                      onChange={(e) => setDemandForm((f) => ({ ...f, blood_group: e.target.value }))}
                    >
                      {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Blood Component</label>
                    <select
                      className="form-select"
                      value={demandForm.component}
                      onChange={(e) => setDemandForm((f) => ({ ...f, component: e.target.value }))}
                    >
                      {COMPONENTS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Forecast Horizon</label>
                    <select
                      className="form-select"
                      value={demandForm.horizon}
                      onChange={(e) => setDemandForm((f) => ({ ...f, horizon: e.target.value }))}
                    >
                      {HORIZONS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Target Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={demandForm.date}
                      onChange={(e) => setDemandForm((f) => ({ ...f, date: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Lag 1 (t-1 day units)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.lag_1}
                      onChange={(e) => setDemandForm((f) => ({ ...f, lag_1: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Lag 7 (t-7 days)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.lag_7}
                      onChange={(e) => setDemandForm((f) => ({ ...f, lag_7: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Lag 14 (t-14 days)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.lag_14}
                      onChange={(e) => setDemandForm((f) => ({ ...f, lag_14: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Lag 28 (t-28 days)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.lag_28}
                      onChange={(e) => setDemandForm((f) => ({ ...f, lag_28: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Rolling Mean (7d)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.rolling_mean_7}
                      onChange={(e) => setDemandForm((f) => ({ ...f, rolling_mean_7: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Rolling Mean (14d)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.rolling_mean_14}
                      onChange={(e) => setDemandForm((f) => ({ ...f, rolling_mean_14: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Rolling Std Dev (7d)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-input"
                      value={demandForm.rolling_std_7}
                      onChange={(e) => setDemandForm((f) => ({ ...f, rolling_std_7: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-secondary w-full" style={{ padding: '11px 16px' }} disabled={demandLoading}>
                  {demandLoading ? <><span className="spinner" /> Forecasting Demand...</> : <><TrendingUp size={16} /> Generate Demand Forecast</>}
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="card-title"><TrendingUp size={17} color="var(--secondary)" /> Forecast Trajectory</span>
              {demandResult?.latency_ms !== undefined && (
                <span className="chip font-mono"><Clock size={12} /> {demandResult.latency_ms}ms</span>
              )}
            </div>
            <div className="card-body">
              {demandResult?.forecast ? (
                <div style={{ animation: 'slideUp 0.3s ease both' }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '16px 18px', borderRadius: 12,
                    background: 'linear-gradient(135deg, #eff6ff, #dbeafe)',
                    border: '1px solid #bfdbfe', marginBottom: 18,
                  }}>
                    <div>
                      <div className="text-xs" style={{ fontWeight: 700, color: '#1e40af', textTransform: 'uppercase' }}>
                        Predicted Demand ({demandForm.blood_group} · {demandForm.component})
                      </div>
                      <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 34, fontWeight: 800, color: '#1e3a8a', lineHeight: 1.1, marginTop: 4 }}>
                        {Number(demandResult.forecast.units_requested).toFixed(1)} <span style={{ fontSize: 16, fontWeight: 600 }}>units</span>
                      </div>
                    </div>
                    <span className="badge badge-info">{demandResult.forecast.horizon}</span>
                  </div>

                  <div style={{ width: '100%', height: 205, marginBottom: 14 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={demandChartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="demandArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: 10, border: '1px solid #e2e8f0',
                            boxShadow: '0 8px 20px rgba(15,23,42,0.1)', fontSize: 12.5,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="units"
                          name="Units"
                          stroke="#2563eb"
                          strokeWidth={2.5}
                          fill="url(#demandArea)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <table>
                    <tbody>
                      <tr>
                        <td className="text-muted">Expected MAE / RMSE</td>
                        <td className="font-mono text-xs">
                          {demandResult.forecast.expected_mae ?? '—'} / {demandResult.forecast.expected_rmse ?? '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="text-muted">Model Version</td>
                        <td><span className="badge badge-info">v{demandResult.model?.model_version || '1.0.0'}</span></td>
                      </tr>
                      <tr>
                        <td className="text-muted">Request ID</td>
                        <td className="font-mono text-xs" style={{ wordBreak: 'break-all' }}>{demandResult.request_id}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon-circle"><TrendingUp size={26} /></div>
                  <div>
                    <strong>Awaiting Lag Series</strong>
                    <p className="text-muted text-xs mt-1">
                      Select facility, blood component & historical lags to render the forecast curve.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recent Session History */}
      {history.length > 0 && (
        <div className="card mt-4 stagger-2">
          <div className="card-header">
            <span className="card-title"><History size={16} color="var(--text-muted)" /> Recent Session Inferences</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => { setHistory([]); localStorage.removeItem('ll_pred_history'); }}
            >
              Clear
            </button>
          </div>
          <div className="card-body" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {history.map((item, idx) => (
              <div key={idx} className="chip" style={{ padding: '6px 12px' }}>
                <strong>{item.type}:</strong> {item.summary}
                <span className="text-muted">({item.latency}ms · {item.time})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );
}
