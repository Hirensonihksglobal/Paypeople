import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Play,
  Calculator,
  ShieldCheck,
  Clock,
  User,
  CheckCircle2,
  AlertTriangle,
  X,
  Edit2,
  Trash2,
  Sparkles,
  Info,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useSelector } from 'react-redux';
import './LeavePoliciesView.scss';

export default function LeavePoliciesView() {
  const toast = useToast();
  const user = useSelector((s) => s.auth.user);
  const isHrOrAdmin = ['ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'SYSTEM_ADMIN'].includes(user?.role);

  const [policies, setPolicies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  // Policy Form Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [activePolicyId, setActivePolicyId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    is_default: false,
    accrual_frequency: 'MONTHLY',
    accrual_amount: 1.5,
    annual_entitlement: 18.0,
    accrual_timing: 'BEGINNING_OF_PERIOD',
    waiting_period_months: 3,
    waiting_period_days: 0,
    probation_eligible: false,
    prorated_first_period: true,
    carry_forward_allowed: true,
    max_carry_forward: 10,
    carry_forward_expiry_months: 12,
    allow_negative_balance: false,
    max_balance: 30,
    rounding_rule: 'NEAREST_HALF',
  });
  const [submitting, setSubmitting] = useState(false);

  // Accrual Preview Tool State
  const [previewEmployeeId, setPreviewEmployeeId] = useState('');
  const [previewPolicyId, setPreviewPolicyId] = useState('');
  const [previewSampleHireDate, setPreviewSampleHireDate] = useState('2026-01-15');
  const [previewStartDate, setPreviewStartDate] = useState('2026-01-01');
  const [previewEndDate, setPreviewEndDate] = useState('2026-08-31');
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Scheduler Run Modal State
  const [isSchedulerModalOpen, setIsSchedulerModalOpen] = useState(false);
  const [targetMonth, setTargetMonth] = useState('2026-11');
  const [schedulerResult, setSchedulerResult] = useState(null);
  const [schedulerRunning, setSchedulerRunning] = useState(false);

  // Load Policies & Employees
  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const [pRes, eRes] = await Promise.all([
        api.get('/time-off/policies'),
        api.get('/employees?limit=100').catch(() => ({ data: [] })),
      ]);
      const policiesList = pRes?.data?.data || pRes?.data || [];
      const employeesList = Array.isArray(eRes?.data?.data) ? eRes.data.data : (Array.isArray(eRes?.data) ? eRes.data : []);
      setPolicies(policiesList);
      setEmployees(employeesList);
      if (policiesList.length > 0 && !previewPolicyId) {
        setPreviewPolicyId(policiesList[0].id);
      }
    } catch (err) {
      toast.show(err.message || 'Failed to load policies', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  // Handle Form Open
  const handleOpenCreate = () => {
    setModalMode('create');
    setActivePolicyId(null);
    setFormData({
      name: '',
      description: '',
      is_default: false,
      accrual_frequency: 'MONTHLY',
      accrual_amount: 1.5,
      annual_entitlement: 18.0,
      accrual_timing: 'BEGINNING_OF_PERIOD',
      waiting_period_months: 3,
      waiting_period_days: 0,
      probation_eligible: false,
      prorated_first_period: true,
      carry_forward_allowed: true,
      max_carry_forward: 10,
      carry_forward_expiry_months: 12,
      allow_negative_balance: false,
      max_balance: 30,
      rounding_rule: 'NEAREST_HALF',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setModalMode('edit');
    setActivePolicyId(p.id);
    setFormData({
      name: p.name,
      description: p.description || '',
      is_default: p.is_default,
      accrual_frequency: p.accrual_frequency || 'MONTHLY',
      accrual_amount: p.accrual_amount,
      annual_entitlement: p.annual_entitlement || 18.0,
      accrual_timing: p.accrual_timing || 'BEGINNING_OF_PERIOD',
      waiting_period_months: p.waiting_period_months ?? 0,
      waiting_period_days: p.waiting_period_days ?? 0,
      probation_eligible: p.probation_eligible || false,
      prorated_first_period: p.prorated_first_period !== false,
      carry_forward_allowed: p.carry_forward_allowed !== false,
      max_carry_forward: p.max_carry_forward ?? 0,
      carry_forward_expiry_months: p.carry_forward_expiry_months ?? 12,
      allow_negative_balance: p.allow_negative_balance || false,
      max_balance: p.max_balance || 30,
      rounding_rule: p.rounding_rule || 'NEAREST_HALF',
    });
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.show('Policy name is required', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        await api.post('/time-off/policies', formData);
        toast.show('Leave policy created successfully', 'success');
      } else {
        await api.put(`/time-off/policies/${activePolicyId}`, formData);
        toast.show('Leave policy updated successfully', 'success');
      }
      setIsModalOpen(false);
      fetchPolicies();
    } catch (err) {
      toast.show(err.message || 'Failed to save policy', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePolicy = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate policy "${name}"?`)) return;
    try {
      await api.delete(`/time-off/policies/${id}`);
      toast.show(`Policy "${name}" deactivated`, 'success');
      fetchPolicies();
    } catch (err) {
      toast.show(err.message || 'Failed to deactivate policy', 'error');
    }
  };

  // Run Accrual Preview
  const handleRunPreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await api.post('/time-off/policies/preview', {
        policy_id: previewPolicyId || undefined,
        employee_id: previewEmployeeId || undefined,
        sample_hire_date: previewSampleHireDate || undefined,
        start_date: previewStartDate,
        end_date: previewEndDate,
      });
      setPreviewData(res?.data?.data || res?.data || null);
    } catch (err) {
      toast.show(err.message || 'Failed to generate preview', 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  // Run Accrual Scheduler
  const handleExecuteScheduler = async () => {
    setSchedulerRunning(true);
    try {
      const res = await api.post('/time-off/policies/run-accrual', {
        target_month: targetMonth,
      });
      const schedData = res?.data?.data || res?.data;
      setSchedulerResult(schedData || null);
      toast.show(
        `Accrual scheduler executed: ${schedData?.accrued || 0} employees credited.`,
        'success'
      );
    } catch (err) {
      toast.show(err.message || 'Failed to execute scheduler', 'error');
    } finally {
      setSchedulerRunning(false);
    }
  };

  return (
    <div className="leave-policies-view">
      {/* ── 1. Header & Actions ── */}
      <div className="lp-header-card">
        <div className="lp-header-card__info">
          <h2>Leave Accrual Policies</h2>
          <p>
            Configure customizable leave accrual rules per employee category, probation waiting periods,
            carry-forward caps, and automatic credit schedulers.
          </p>
        </div>

        <div className="lp-header-card__actions">
          {isHrOrAdmin && (
            <>
              <button
                type="button"
                className="lp-btn lp-btn--secondary"
                onClick={() => {
                  setSchedulerResult(null);
                  setIsSchedulerModalOpen(true);
                }}
              >
                <Play size={15} />
                <span>Run Accrual Scheduler</span>
              </button>

              <button
                type="button"
                className="lp-btn lp-btn--primary"
                onClick={handleOpenCreate}
              >
                <Plus size={15} />
                <span>Create Leave Policy</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── 2. Active Policies Cards ── */}
      <div className="lp-policies-grid">
        {loading ? (
          <Skeleton count={3} height={180} />
        ) : policies.length === 0 ? (
          <EmptyState
            title="No Leave Policies Configured"
            description="Create an accrual policy to define automated leave entitlements and waiting periods."
          />
        ) : (
          policies.map((p) => (
            <div key={p.id} className="lp-policy-card">
              <div className="lp-policy-card__top">
                <div className="lp-policy-card__title-group">
                  <h3 className="lp-policy-card__title">{p.name}</h3>
                  {p.is_default && <span className="lp-default-badge">DEFAULT</span>}
                </div>

                {isHrOrAdmin && (
                  <div className="lp-policy-card__actions">
                    <button
                      type="button"
                      className="lp-icon-btn"
                      onClick={() => handleOpenEdit(p)}
                      title="Edit Policy"
                    >
                      <Edit2 size={15} />
                    </button>
                    {!p.is_default && (
                      <button
                        type="button"
                        className="lp-icon-btn lp-icon-btn--danger"
                        onClick={() => handleDeletePolicy(p.id, p.name)}
                        title="Deactivate Policy"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <p className="lp-policy-card__desc">
                {p.description || 'Custom organizational accrual policy.'}
              </p>

              <div className="lp-policy-specs">
                <div className="lp-spec-item">
                  <span className="lp-spec-label">Accrual Rate:</span>
                  <span className="lp-spec-val">
                    {p.accrual_amount} Days / {p.accrual_frequency.toLowerCase()}
                  </span>
                </div>

                <div className="lp-spec-item">
                  <span className="lp-spec-label">Waiting Period:</span>
                  <span className="lp-spec-val">
                    {p.waiting_period_months > 0
                      ? `${p.waiting_period_months} completed month(s)`
                      : 'Immediate (No waiting period)'}
                  </span>
                </div>

                <div className="lp-spec-item">
                  <span className="lp-spec-label">Annual Cap:</span>
                  <span className="lp-spec-val">
                    {p.annual_entitlement ? `${p.annual_entitlement} Days` : 'Unlimited'}
                  </span>
                </div>

                <div className="lp-spec-item">
                  <span className="lp-spec-label">Max Balance:</span>
                  <span className="lp-spec-val">
                    {p.max_balance ? `${p.max_balance} Days` : 'No limit'}
                  </span>
                </div>

                <div className="lp-spec-item">
                  <span className="lp-spec-label">Carry Forward:</span>
                  <span className="lp-spec-val">
                    {p.carry_forward_allowed
                      ? `Allowed (Max ${p.max_carry_forward} Days)`
                      : 'No carry forward'}
                  </span>
                </div>

                <div className="lp-spec-item">
                  <span className="lp-spec-label">Assigned:</span>
                  <span className="lp-spec-val">{p.employee_count} Employees</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── 3. Interactive Accrual Preview Tool ── */}
      <div className="lp-preview-card">
        <div className="lp-preview-card__header">
          <div className="lp-preview-card__title-group">
            <div className="lp-preview-icon">
              <Calculator size={18} />
            </div>
            <div>
              <h3>Accrual Calculation Preview Tool</h3>
              <p>
                Simulate month-by-month leave accruals against employee hire dates, waiting periods, and
                proration rules.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="lp-btn lp-btn--primary"
            onClick={handleRunPreview}
            disabled={previewLoading}
          >
            <Sparkles size={15} />
            <span>{previewLoading ? 'Calculating...' : 'Preview Accrual Timeline'}</span>
          </button>
        </div>

        {/* Preview Input Parameters */}
        <div className="lp-preview-inputs">
          <div className="lp-input-group">
            <label>Select Policy to Test:</label>
            <select
              className="lp-select"
              value={previewPolicyId}
              onChange={(e) => setPreviewPolicyId(e.target.value)}
            >
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.accrual_amount} d/{p.accrual_frequency.toLowerCase()})
                </option>
              ))}
            </select>
          </div>

          <div className="lp-input-group">
            <label>Simulate for Employee:</label>
            <select
              className="lp-select"
              value={previewEmployeeId}
              onChange={(e) => {
                setPreviewEmployeeId(e.target.value);
                const emp = employees.find((x) => x.id === e.target.value);
                if (emp?.hireDate) {
                  setPreviewSampleHireDate(new Date(emp.hireDate).toISOString().slice(0, 10));
                }
              }}
            >
              <option value="">Custom Sample Hire Date</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName} ({e.employeeCode})
                </option>
              ))}
            </select>
          </div>

          <div className="lp-input-group">
            <label>Sample Hire Date:</label>
            <input
              type="date"
              className="lp-input"
              value={previewSampleHireDate}
              onChange={(e) => {
                setPreviewSampleHireDate(e.target.value);
                setPreviewEmployeeId('');
              }}
            />
          </div>

          <div className="lp-input-group">
            <label>Start Simulation:</label>
            <input
              type="date"
              className="lp-input"
              value={previewStartDate}
              onChange={(e) => setPreviewStartDate(e.target.value)}
            />
          </div>

          <div className="lp-input-group">
            <label>End Simulation:</label>
            <input
              type="date"
              className="lp-input"
              value={previewEndDate}
              onChange={(e) => setPreviewEndDate(e.target.value)}
            />
          </div>
        </div>

        {/* Preview Timeline Output */}
        {previewData && (
          <div className="lp-timeline-output">
            <div className="lp-timeline-meta">
              <div className="lp-timeline-kpi">
                <span>Waiting Period Completion:</span>
                <strong>{previewData.waitingPeriodEndDate}</strong>
              </div>
              <div className="lp-timeline-kpi">
                <span>Final Estimated Balance:</span>
                <strong style={{ color: '#16a34a' }}>
                  {previewData.finalEstimatedBalance} Days
                </strong>
              </div>
            </div>

            <div className="lp-timeline-table-wrapper">
              <table className="lp-timeline-table">
                <thead>
                  <tr>
                    <th>Month Period</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Credit (Days)</th>
                    <th style={{ textAlign: 'right' }}>Cumulative Balance</th>
                    <th>Rule Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  {(previewData.timeline || []).map((item, idx) => (
                    <tr key={idx} className={`lp-timeline-tr lp-timeline-tr--${item.status.toLowerCase()}`}>
                      <td className="lp-timeline-td--period">{item.period}</td>
                      <td>
                        <span className={`lp-status-pill lp-status-pill--${item.status.toLowerCase()}`}>
                          {item.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="lp-timeline-td--credit">
                        {item.accrual > 0 ? `+${item.accrual}` : '0'}
                      </td>
                      <td className="lp-timeline-td--bal">{item.balance}</td>
                      <td className="lp-timeline-td--expl">{item.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── 4. Policy Create / Edit Modal ── */}
      {isModalOpen && (
        <div className="lp-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="lp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="lp-modal-card__header">
              <h3>{modalMode === 'create' ? 'Create Leave Accrual Policy' : 'Edit Leave Accrual Policy'}</h3>
              <button type="button" className="lp-icon-btn" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="lp-modal-form">
              <div className="lp-form-row">
                <div className="lp-form-group">
                  <label>Policy Name *</label>
                  <input
                    type="text"
                    className="lp-input"
                    placeholder="e.g. Standard Full-Time Policy"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>

                <div className="lp-form-group">
                  <label>Accrual Frequency *</label>
                  <select
                    className="lp-select"
                    value={formData.accrual_frequency}
                    onChange={(e) => setFormData({ ...formData, accrual_frequency: e.target.value })}
                  >
                    <option value="MONTHLY">Monthly</option>
                    <option value="QUARTERLY">Quarterly</option>
                    <option value="ANNUALLY">Annually</option>
                  </select>
                </div>
              </div>

              <div className="lp-form-row">
                <div className="lp-form-group">
                  <label>Accrual Amount (Days per cycle) *</label>
                  <input
                    type="number"
                    step="0.25"
                    className="lp-input"
                    value={formData.accrual_amount}
                    onChange={(e) => setFormData({ ...formData, accrual_amount: parseFloat(e.target.value) })}
                    required
                  />
                </div>

                <div className="lp-form-group">
                  <label>Annual Entitlement Cap</label>
                  <input
                    type="number"
                    step="0.5"
                    className="lp-input"
                    placeholder="e.g. 18.0"
                    value={formData.annual_entitlement}
                    onChange={(e) => setFormData({ ...formData, annual_entitlement: parseFloat(e.target.value) })}
                  />
                </div>
              </div>

              <div className="lp-form-row">
                <div className="lp-form-group">
                  <label>Waiting Period (Completed Months from Hire Date) *</label>
                  <input
                    type="number"
                    min="0"
                    className="lp-input"
                    placeholder="e.g. 3 months"
                    value={formData.waiting_period_months}
                    onChange={(e) => setFormData({ ...formData, waiting_period_months: parseInt(e.target.value, 10) || 0 })}
                    required
                  />
                </div>

                <div className="lp-form-group">
                  <label>Credit Timing *</label>
                  <select
                    className="lp-select"
                    value={formData.accrual_timing}
                    onChange={(e) => setFormData({ ...formData, accrual_timing: e.target.value })}
                  >
                    <option value="BEGINNING_OF_PERIOD">Beginning of Period</option>
                    <option value="END_OF_PERIOD">End of Period</option>
                    <option value="AFTER_COMPLETED_SERVICE">After Completed Service</option>
                  </select>
                </div>
              </div>

              <div className="lp-form-row">
                <div className="lp-form-group">
                  <label>Max Balance Cap (Days)</label>
                  <input
                    type="number"
                    step="1"
                    className="lp-input"
                    placeholder="e.g. 30"
                    value={formData.max_balance}
                    onChange={(e) => setFormData({ ...formData, max_balance: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="lp-form-group">
                  <label>Max Carry Forward (Days)</label>
                  <input
                    type="number"
                    step="1"
                    className="lp-input"
                    placeholder="e.g. 10"
                    value={formData.max_carry_forward}
                    onChange={(e) => setFormData({ ...formData, max_carry_forward: parseFloat(e.target.value) })}
                  />
                </div>
              </div>

              <div className="lp-form-group">
                <label>Description</label>
                <textarea
                  className="lp-textarea"
                  rows={2}
                  placeholder="Notes explaining policy eligibility, probation rules and guidelines..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="lp-checkbox-row">
                <label className="lp-checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.prorated_first_period}
                    onChange={(e) => setFormData({ ...formData, prorated_first_period: e.target.checked })}
                  />
                  <span>Prorate accrual for mid-month joiners / eligibility completion</span>
                </label>

                <label className="lp-checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.is_default}
                    onChange={(e) => setFormData({ ...formData, is_default: e.target.checked })}
                  />
                  <span>Set as Default Organization Policy</span>
                </label>
              </div>

              <div className="lp-modal-card__footer">
                <button type="button" className="lp-btn lp-btn--secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="lp-btn lp-btn--primary" disabled={submitting}>
                  {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Policy' : 'Update Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 5. Run Accrual Scheduler Modal ── */}
      {isSchedulerModalOpen && (
        <div className="lp-modal-overlay" onClick={() => setIsSchedulerModalOpen(false)}>
          <div className="lp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="lp-modal-card__header">
              <h3>Run Leave Accrual Scheduler</h3>
              <button type="button" className="lp-icon-btn" onClick={() => setIsSchedulerModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="lp-modal-body" style={{ padding: '1.25rem 1.5rem' }}>
              <p style={{ fontSize: '0.8125rem', color: '#6b7280', margin: '0 0 1rem 0' }}>
                This job evaluates active employees under their configured leave policy, checks completed waiting
                periods, and creates immutable credit ledger records. Duplicate runs for the same target month are
                automatically prevented.
              </p>

              <div className="lp-form-group" style={{ marginBottom: '1.25rem' }}>
                <label>Select Target Month (YYYY-MM):</label>
                <input
                  type="month"
                  className="lp-input"
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(e.target.value)}
                />
              </div>

              {schedulerResult && (
                <div className="lp-scheduler-result">
                  <div className="lp-scheduler-kpis">
                    <div className="lp-kpi-box">
                      <span>Processed:</span>
                      <strong>{schedulerResult.processed}</strong>
                    </div>
                    <div className="lp-kpi-box lp-kpi-box--green">
                      <span>Accrued:</span>
                      <strong>{schedulerResult.accrued}</strong>
                    </div>
                    <div className="lp-kpi-box lp-kpi-box--amber">
                      <span>Skipped (Waiting):</span>
                      <strong>{schedulerResult.skippedWaitingPeriod}</strong>
                    </div>
                    <div className="lp-kpi-box lp-kpi-box--blue">
                      <span>Already Credited:</span>
                      <strong>{schedulerResult.skippedAlreadyCredited}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lp-modal-card__footer">
              <button
                type="button"
                className="lp-btn lp-btn--secondary"
                onClick={() => setIsSchedulerModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="lp-btn lp-btn--primary"
                onClick={handleExecuteScheduler}
                disabled={schedulerRunning}
              >
                {schedulerRunning ? 'Executing...' : 'Run Scheduler Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
