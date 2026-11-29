import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ClipboardCheck,
  Search,
  CheckCircle2,
  XCircle,
  Edit3,
  ShieldAlert,
  AlertCircle,
  FileText,
  UserCheck,
} from 'lucide-react';
import Layout from '../Layout';
import api from '../api';
import { useToast } from '../ToastContext';

export default function Recommendations() {
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [recId, setRecId] = useState(searchParams.get('id') || '');
  const [rec, setRec] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Review form
  const [action, setAction] = useState('approved');
  const [comment, setComment] = useState('');
  const [modifications, setModifications] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [recentRecs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ll_recent_recs') || '[]'); }
    catch { return []; }
  });

  const loadRecommendation = useCallback(async (idToFetch) => {
    const target = (idToFetch ?? recId).trim();
    if (!target) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/recommendations/${target}`);
      setRec(data);
    } catch (err) {
      setRec(null);
      setError(err.response?.data?.error?.message || err.message || 'Recommendation not found in your hospital scope.');
    } finally {
      setLoading(false);
    }
  }, [recId]);

  useEffect(() => {
    const qId = searchParams.get('id');
    if (qId) {
      setRecId(qId);
      loadRecommendation(qId);
    }
  }, [searchParams, loadRecommendation]);

  const handleReview = async (e) => {
    e.preventDefault();
    if (!rec) return;
    setSubmitting(true);
    setError('');

    try {
      const payload = {
        action,
        comment: comment.trim() || undefined,
        modifications: action === 'modified' ? modifications.trim() : undefined,
      };

      const { data } = await api.post(`/recommendations/${rec.recommendation_id}/review`, payload);
      setRec({
        ...rec,
        status: data.status,
        review_details: data.review_details,
      });
      setComment('');
      setModifications('');
      toast.success(`Decision recorded: ${action.toUpperCase()}`, `Audit trail saved for ${rec.recommendation_id}`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Failed to record review';
      setError(msg);
      toast.error('Review submission failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const getPriorityBadge = (p) => {
    if (p === 'CRITICAL') return 'badge-danger';
    if (p === 'HIGH') return 'badge-warning';
    return 'badge-info';
  };

  const getStatusBadge = (s) => {
    if (s === 'approved') return 'badge-success';
    if (s === 'rejected') return 'badge-danger';
    if (s === 'modified') return 'badge-purple';
    return 'badge-warning';
  };

  return (
    <Layout title="Human-In-The-Loop Review">
      <div className="section-header">
        <div>
          <h1 className="section-title">Clinical HITL Governance</h1>
          <p className="section-sub">
            Verify, approve, modify, or reject AI-generated recommendations before execution
          </p>
        </div>
      </div>

      {/* Quick Queue from recent Agent Runs */}
      {recentRecs.length > 0 && (
        <div className="card mb-4 stagger-1">
          <div className="card-header" style={{ padding: '12px 18px' }}>
            <span className="card-title" style={{ fontSize: 13.5 }}>
              <FileText size={15} color="var(--primary)" /> Recent Recommendations Queue
            </span>
          </div>
          <div className="card-body" style={{ padding: '12px 18px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {recentRecs.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${rec?.recommendation_id === item.id ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => { setRecId(item.id); loadRecommendation(item.id); }}
              >
                <span>{item.title?.slice(0, 32) || item.id}</span>
                <span className={`badge ${getPriorityBadge(item.priority)}`} style={{ fontSize: 10 }}>
                  {item.priority || 'INFO'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid-12-10 stagger-2">
        {/* Left Details */}
        <div className="card">
          <div className="card-header">
            <span className="card-title"><ClipboardCheck size={17} color="var(--primary)" /> Recommendation Inspection</span>
          </div>
          <div className="card-body">
            <form onSubmit={(e) => { e.preventDefault(); loadRecommendation(); }} style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
              <div className="input-with-icon" style={{ flex: 1 }}>
                <Search size={15} className="input-icon-left" />
                <input
                  type="text"
                  placeholder="Enter Recommendation ID (e.g. rec_xxxx)"
                  className="form-input font-mono"
                  value={recId}
                  onChange={(e) => setRecId(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? <span className="spinner" /> : 'Fetch'}
              </button>
            </form>

            {error && (
              <div className="alert alert-error">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="loading-state">
                <span className="spinner spinner-dark" />
                <span>Fetching recommendation from hospital scope...</span>
              </div>
            ) : rec ? (
              <div style={{ animation: 'slideUp 0.3s ease both' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                  <div>
                    <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>{rec.title}</h3>
                    <div className="font-mono text-xs text-muted mt-1">{rec.recommendation_id}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <span className={`badge ${getPriorityBadge(rec.priority)}`}>{rec.priority}</span>
                    <span className={`badge ${getStatusBadge(rec.status)}`}>{rec.status}</span>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: 16, borderRadius: 12, border: '1px solid var(--border)', marginBottom: 16 }}>
                  <div className="text-xs text-muted" style={{ fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>
                    Recommended Clinical Action
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.6 }}>
                    {rec.recommendation_text || rec.text}
                  </p>
                  {Array.isArray(rec.action_items) && rec.action_items.length > 0 && (
                    <ul style={{ paddingLeft: 18, marginTop: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
                      {rec.action_items.map((item, idx) => <li key={idx} style={{ marginBottom: 4 }}>{item}</li>)}
                    </ul>
                  )}
                </div>

                <table style={{ marginBottom: 16 }}>
                  <tbody>
                    <tr>
                      <td className="text-muted">Generating Agent</td>
                      <td><span className="chip">{rec.agent_name}</span></td>
                    </tr>
                    <tr>
                      <td className="text-muted">Type / Confidence</td>
                      <td>
                        <span className="font-mono text-xs">{rec.type}</span>
                        {typeof rec.confidence === 'number' && (
                          <span className="badge badge-neutral" style={{ marginLeft: 8 }}>
                            {(rec.confidence * 100).toFixed(0)}% conf
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted">Hospital Tenant</td>
                      <td className="font-mono text-xs">{rec.hospital_id}</td>
                    </tr>
                    {rec.evidence && (
                      <tr>
                        <td className="text-muted">Structured Evidence</td>
                        <td>
                          <pre style={{
                            fontSize: 11.5, fontFamily: 'JetBrains Mono, monospace',
                            background: '#f1f5f9', padding: 10, borderRadius: 8,
                            maxHeight: 170, overflowY: 'auto', margin: 0,
                          }}>
                            {JSON.stringify(rec.evidence, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {rec.review_details && rec.status !== 'pending_review' && (
                  <div style={{
                    padding: 16, borderRadius: 12,
                    background: 'var(--secondary-soft)', border: '1px solid rgba(37, 99, 235, 0.2)',
                  }}>
                    <div style={{ fontWeight: 700, color: 'var(--secondary)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <UserCheck size={16} /> Recorded Human Review Audit
                    </div>
                    <div className="text-sm"><strong>Reviewer ID:</strong> <span className="font-mono">{rec.review_details.reviewer_id}</span></div>
                    <div className="text-sm mt-1"><strong>Outcome:</strong> {rec.review_details.action}</div>
                    {rec.review_details.comment && <div className="text-sm mt-1"><strong>Notes:</strong> {rec.review_details.comment}</div>}
                    {rec.review_details.modifications && <div className="text-sm mt-1"><strong>Modifications:</strong> {rec.review_details.modifications}</div>}
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon-circle"><ClipboardCheck size={26} /></div>
                <div>
                  <strong>No Recommendation Loaded</strong>
                  <p className="text-muted text-xs mt-1">
                    Fetch a Recommendation ID above or run an analysis on the AI Agents page.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Decision Panel */}
        <div className="card">
          <div className="card-header">
            <span className="card-title"><ShieldAlert size={17} color="var(--warning)" /> HITL Authorization Panel</span>
          </div>
          <div className="card-body">
            {!rec ? (
              <div className="empty-state">
                <div>Load a recommendation on the left to authorize or reject it.</div>
              </div>
            ) : rec.status !== 'pending_review' ? (
              <div className="alert alert-info">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>Review Completed ({rec.status})</strong>
                  <div className="text-xs mt-1">This recommendation has already been finalized in the audit log.</div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReview}>
                <div className="alert alert-warning" style={{ fontSize: 12.5 }}>
                  <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Reviewer identity is securely bound to your authenticated JWT account.
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label">Clinical Decision</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      className={`btn ${action === 'approved' ? 'btn-success' : 'btn-outline'}`}
                      onClick={() => setAction('approved')}
                    >
                      <CheckCircle2 size={15} /> Approve
                    </button>
                    <button
                      type="button"
                      className={`btn ${action === 'rejected' ? 'btn-danger' : 'btn-outline'}`}
                      onClick={() => setAction('rejected')}
                    >
                      <XCircle size={15} /> Reject
                    </button>
                    <button
                      type="button"
                      className={`btn ${action === 'modified' ? 'btn-secondary' : 'btn-outline'}`}
                      onClick={() => setAction('modified')}
                    >
                      <Edit3 size={15} /> Modify
                    </button>
                  </div>
                </div>

                {action === 'modified' && (
                  <div className="form-group" style={{ animation: 'slideUp 0.2s ease both' }}>
                    <label className="form-label">Approved Modifications *</label>
                    <textarea
                      className="form-textarea"
                      rows="3"
                      placeholder="Specify adjusted unit counts, components, or alternative strategy..."
                      value={modifications}
                      onChange={(e) => setModifications(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Clinical / Operational Justification</label>
                  <textarea
                    className="form-textarea"
                    rows="3"
                    placeholder="Document rationale for hospital audit compliance..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className={`btn ${action === 'approved' ? 'btn-success' : action === 'rejected' ? 'btn-danger' : 'btn-secondary'} w-full`}
                  style={{ padding: '11px 16px' }}
                  disabled={submitting}
                >
                  {submitting ? <><span className="spinner" /> Recording Decision...</> : `Confirm & Record ${action.toUpperCase()}`}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
