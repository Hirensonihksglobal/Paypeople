import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  User,
  Clock,
  Building2,
  Briefcase,
  AlertCircle,
  Users,
  Search,
  MessageSquare,
  X,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useSelector } from 'react-redux';
import './ManagerApprovalsView.scss';

export default function ManagerApprovalsView() {
  const toast = useToast();
  const user = useSelector((s) => s.auth.user);

  const [pendingRequests, setPendingRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgressId, setActionInProgressId] = useState(null);

  // Refusal Modal
  const [refusalTargetId, setRefusalTargetId] = useState(null);
  const [refusalReason, setRefusalReason] = useState('');
  const [refusing, setRefusing] = useState(false);

  const fetchPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/time-off/manager/pending');
      setPendingRequests(res?.data?.data || res?.data || []);
    } catch (err) {
      toast.show(err.message || 'Failed to load manager approvals', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  // Handle Approve Request
  const handleApprove = async (id, empName) => {
    setActionInProgressId(id);
    try {
      await api.put(`/time-off/requests/${id}/approve`);
      toast.show(`Leave request for ${empName} approved successfully`, 'success');
      setPendingRequests((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      toast.show(err.message || 'Failed to approve request', 'error');
    } finally {
      setActionInProgressId(null);
    }
  };

  // Open Refusal Modal
  const handleOpenRefuseModal = (id) => {
    setRefusalTargetId(id);
    setRefusalReason('');
  };

  // Submit Refusal
  const handleConfirmRefusal = async (e) => {
    e.preventDefault();
    if (!refusalReason.trim()) {
      toast.show('Please provide a reason for refusal', 'warning');
      return;
    }
    setRefusing(true);
    try {
      await api.put(`/time-off/requests/${refusalTargetId}/refuse`, {
        refusal_reason: refusalReason.trim(),
      });
      toast.show('Leave request refused', 'info');
      setPendingRequests((prev) => prev.filter((r) => r.id !== refusalTargetId));
      setRefusalTargetId(null);
      setRefusalReason('');
    } catch (err) {
      toast.show(err.message || 'Failed to refuse request', 'error');
    } finally {
      setRefusing(false);
    }
  };

  return (
    <div className="manager-approvals-view">
      {/* ── 1. Header Card ── */}
      <div className="mav-header-card">
        <div className="mav-header-card__info">
          <h2>Team Leave Approvals</h2>
          <p>
            Review and decide on time off requests submitted by your direct reporting team members.
            Checks real-time leave balances and warns of concurrent team schedule conflicts.
          </p>
        </div>

        <div className="mav-header-card__badge">
          <span>Pending Decisions:</span>
          <strong>{pendingRequests.length}</strong>
        </div>
      </div>

      {/* ── 2. Requests Grid / List ── */}
      <div className="mav-list">
        {loading ? (
          <div style={{ padding: '24px' }}>
            <Skeleton count={4} height={140} />
          </div>
        ) : pendingRequests.length === 0 ? (
          <EmptyState
            title="All Caught Up!"
            description="You have no pending team leave requests waiting for your approval."
          />
        ) : (
          pendingRequests.map((req) => {
            const hasConflict = req.conflicts && req.conflicts.length > 0;
            const empName = `${req.employee.first_name || ''} ${req.employee.last_name || ''}`.trim() || 'Employee';

            return (
              <div key={req.id} className="mav-card">
                <div className="mav-card__left">
                  {/* Employee Info Header */}
                  <div className="mav-card__emp-row">
                    <div className="mav-avatar">
                      {empName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="mav-emp-name">{empName}</h3>
                      <span className="mav-emp-sub">
                        {req.employee.employee_code} • {req.employee.department?.name || 'Department'} • {req.employee.job?.name || 'Job'}
                      </span>
                    </div>
                  </div>

                  {/* Leave Details Pills */}
                  <div className="mav-details-row">
                    <div className="mav-detail-pill">
                      <span className="mav-pill-label">Type:</span>
                      <strong style={{ color: req.type?.color || '#2563eb' }}>
                        {req.type?.name} ({req.type?.code})
                      </strong>
                    </div>

                    <div className="mav-detail-pill">
                      <span className="mav-pill-label">Dates:</span>
                      <strong>
                        {new Date(req.date_from).toISOString().slice(0, 10)} to {new Date(req.date_to).toISOString().slice(0, 10)}
                      </strong>
                    </div>

                    <div className="mav-detail-pill">
                      <span className="mav-pill-label">Requested:</span>
                      <strong style={{ color: '#d97706' }}>{req.days} Day(s)</strong>
                    </div>

                    <div className="mav-detail-pill">
                      <span className="mav-pill-label">Current Balance:</span>
                      <strong style={{ color: req.available_balance >= req.days ? '#16a34a' : '#dc2626' }}>
                        {req.available_balance} Days Available
                      </strong>
                    </div>
                  </div>

                  {/* Reason Text */}
                  {req.reason && (
                    <div className="mav-reason-box">
                      <MessageSquare size={14} className="mav-reason-icon" />
                      <span>{req.reason}</span>
                    </div>
                  )}

                  {/* Conflict Alert Warning */}
                  {hasConflict && (
                    <div className="mav-conflict-alert">
                      <AlertTriangle size={16} className="mav-conflict-icon" />
                      <div className="mav-conflict-text">
                        <strong>Team Overlap Warning:</strong>{' '}
                        {req.conflicts.map((c, i) => (
                          <span key={i}>
                            {c.employeeName} is on {c.type} ({c.dateFrom} to {c.dateTo}){i < req.conflicts.length - 1 ? ', ' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="mav-card__right">
                  <button
                    type="button"
                    className="mav-btn mav-btn--approve"
                    disabled={actionInProgressId === req.id}
                    onClick={() => handleApprove(req.id, empName)}
                  >
                    <CheckCircle2 size={16} />
                    <span>{actionInProgressId === req.id ? 'Approving...' : 'Approve Leave'}</span>
                  </button>

                  <button
                    type="button"
                    className="mav-btn mav-btn--refuse"
                    disabled={actionInProgressId === req.id}
                    onClick={() => handleOpenRefuseModal(req.id)}
                  >
                    <XCircle size={16} />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── 3. Refusal Reason Modal ── */}
      {refusalTargetId && (
        <div className="mav-modal-overlay" onClick={() => setRefusalTargetId(null)}>
          <div className="mav-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mav-modal-card__header">
              <h3>Refuse Leave Request</h3>
              <button
                type="button"
                className="mav-icon-btn"
                onClick={() => setRefusalTargetId(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmRefusal} className="mav-modal-form">
              <p style={{ fontSize: '0.8125rem', color: '#6b7280', margin: 0 }}>
                Please provide a reason for rejecting this leave request. This will be sent as an in-app
                notification to the employee.
              </p>

              <div className="mav-form-group">
                <label>Reason for Refusal *</label>
                <textarea
                  className="mav-textarea"
                  rows={3}
                  placeholder="e.g. Critical project deadline, staffing shortage, please reschedule..."
                  value={refusalReason}
                  onChange={(e) => setRefusalReason(e.target.value)}
                  required
                />
              </div>

              <div className="mav-modal-card__footer">
                <button
                  type="button"
                  className="mav-btn mav-btn--secondary"
                  onClick={() => setRefusalTargetId(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="mav-btn mav-btn--refuse-confirm"
                  disabled={refusing}
                >
                  {refusing ? 'Refusing...' : 'Confirm Refusal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
