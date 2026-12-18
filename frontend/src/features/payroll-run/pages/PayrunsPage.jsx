import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  ChevronLeft,
  Calendar,
  DollarSign,
  AlertCircle,
  FileText,
  Mail,
  CheckCircle2,
  X,
  Clock,
  Sparkles,
  Send,
  Download,
  Users,
  RefreshCw,
  CheckSquare,
  Square,
  Trash2,
  Eye,
  Calculator,
  Search,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import './PayrunsPage.scss';

function formatINR(amount) {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0';
  const val = Number(amount);
  return `₹${val.toLocaleString('en-IN')}`;
}

function formatDateDisplay(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTimeDisplay(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatLakhs(amount) {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0';
  const val = Number(amount);
  if (val >= 100000) {
    const inLakhs = (val / 100000).toFixed(2);
    return `₹${inLakhs.endsWith('.00') ? inLakhs.slice(0, -3) : inLakhs}L`;
  }
  return `₹${val.toLocaleString('en-IN')}`;
}

export default function PayrunsPage() {
  const toast = useToast();
  const authUser = useSelector((s) => s.auth.user);
  const canManagePayrun = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_PAYROLL_MANAGER', 'HR_MANAGER'].includes(authUser?.role);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [payruns, setPayruns] = useState([]);
  const [selectedPayrunId, setSelectedPayrunId] = useState(() => searchParams.get('batch') || null);
  const [selectedPayrun, setSelectedPayrun] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [payslipSearch, setPayslipSearch] = useState('');
  const [calcModalSlip, setCalcModalSlip] = useState(null);
  const [calcModalLoading, setCalcModalLoading] = useState(false);
  const [downloadingSlipId, setDownloadingSlipId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const openPayrunDetail = (id) => {
    setSelectedPayrunId(id);
    if (id) {
      setSearchParams({ batch: id });
    } else {
      setSearchParams({});
    }
  };

  // Delete modal state
  const [deleteTargetPayrun, setDeleteTargetPayrun] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Email dispatch state
  const [isSendingEmails, setIsSendingEmails] = useState(false);

  // New Payrun 2-Step Wizard State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1); // 1 = Scope & Dates, 2 = Employee Selection
  const [structures, setStructures] = useState([]);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [employeeSearch, setEmployeeSearch] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    structure_id: '',
    period_start: '',
    period_end: '',
  });
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Fetch payruns list
  const fetchPayruns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/payruns');
      if (res?.data?.data) {
        setPayruns(Array.isArray(res.data.data) ? res.data.data : res.data.data.items || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load payruns');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchPayruns();
  }, [fetchPayruns]);

  // Load structures & strictly ACTIVE employees for wizard
  useEffect(() => {
    async function loadWizardPrerequisites() {
      try {
        const [structRes, empRes] = await Promise.all([
          api.get('/salary-structures').catch(() => null),
          api.get('/employees', { params: { status: 'ACTIVE', limit: 100 } }).catch(() => null),
        ]);

        if (structRes?.data?.data) {
          const structList = Array.isArray(structRes.data.data)
            ? structRes.data.data
            : structRes.data.data.items || [];
          setStructures(structList);
          if (structList.length > 0 && !formData.structure_id) {
            const def = structList.find((s) => s.is_default) || structList[0];
            setFormData((prev) => ({ ...prev, structure_id: def.id }));
          }
        }

        if (empRes?.data?.data) {
          const rawList = Array.isArray(empRes.data.data)
            ? empRes.data.data
            : empRes.data.data.items || [];
          // Strictly keep only ACTIVE employees — never show inactive / suspended / on-leave / terminated staff
          const activeList = rawList.filter((e) => String(e.status || '').toUpperCase() === 'ACTIVE');
          setAvailableEmployees(activeList);
          setSelectedEmployeeIds(activeList.map((e) => e.id));
        }
      } catch (e) {
        console.warn('Prerequisites load error:', e);
      }
    }

    if (isModalOpen) {
      loadWizardPrerequisites();
    }
  }, [isModalOpen]);

  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const handleContinueToEmployees = async () => {
    if (!formData.name || !formData.structure_id || !formData.period_start || !formData.period_end) {
      setModalError('Please fill out all required fields.');
      return;
    }
    if (formData.period_end < formData.period_start) {
      setModalError('Period end date must be on or after the period start date.');
      return;
    }
    setModalError('');
    setEligibilityLoading(true);
    try {
      const res = await api.get('/payruns/eligibility-checks', {
        params: {
          structure_id: formData.structure_id,
          period_start: formData.period_start,
          period_end: formData.period_end,
        },
      });
      const eligList = Array.isArray(res?.data?.data) ? res.data.data : [];
      if (eligList.length > 0) {
        const activeNormalized = eligList
          .filter((item) => !item.status || String(item.status).toUpperCase() === 'ACTIVE')
          .map((item) => ({
            id: item.employee_id,
            employee_code: item.employee_code,
            first_name: item.employee_name,
            last_name: '',
            department: item.department ? { name: item.department } : null,
            designation: item.designation || null,
            wage: item.wage,
            contract_ref: item.contract_ref,
            has_active_contract: item.has_active_contract,
            structure_match: item.structure_match,
            eligible: item.eligible,
            status: 'ACTIVE',
          }));
        setAvailableEmployees(activeNormalized);
        setSelectedEmployeeIds(
          activeNormalized.filter((e) => e.eligible !== false).map((e) => e.id)
        );
      }
    } catch {
      // Fallback already populated availableEmployees with status === 'ACTIVE'
    } finally {
      setEligibilityLoading(false);
      setWizardStep(2);
    }
  };

  // Fetch detailed payrun & payslips when selectedPayrunId changes
  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setSelectedPayrun(null);
      setPayslips([]);
      return;
    }

    setDetailLoading(true);
    try {
      const [detailRes, payslipsRes] = await Promise.all([
        api.get(`/payruns/${id}`),
        api.get('/payslips', { params: { payrun_id: id } }).catch(() => ({ data: { data: [] } })),
      ]);

      if (detailRes?.data?.data) {
        setSelectedPayrun(detailRes.data.data);
      }

      if (payslipsRes?.data?.data) {
        setPayslips(
          Array.isArray(payslipsRes.data.data)
            ? payslipsRes.data.data
            : payslipsRes.data.data.items || []
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load payrun details');
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (selectedPayrunId) {
      loadDetail(selectedPayrunId);
    }
  }, [selectedPayrunId, loadDetail]);

  // Handle Payrun Status Transitions (COMPUTE, VALIDATE, MARK_PAID)
  const handleStatusChange = async (action) => {
    if (!selectedPayrunId) return;
    setActionLoading(true);

    try {
      const res = await api.post(`/payruns/${selectedPayrunId}/status-changes`, { action });
      if (res?.data?.data) {
        toast.success(`Payrun ${action.toLowerCase()} completed successfully!`);
        await loadDetail(selectedPayrunId);
        await fetchPayruns();
      }
    } catch (err) {
      toast.error(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          `Failed to ${action.toLowerCase()} payrun`
      );
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Send Payslips Email Dispatch
  const handleSendPayslips = async () => {
    if (!selectedPayrun) return;
    setIsSendingEmails(true);

    try {
      const res = await api.post(`/payruns/${selectedPayrun.id}/dispatches`, {});
      toast.success(
        `Payslips dispatched successfully! (${res?.data?.data?.dispatched_count || payslips.length} emails queued/sent)`
      );
      await loadDetail(selectedPayrun.id);
    } catch (err) {
      toast.error(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Failed to dispatch payslip emails'
      );
    } finally {
      setIsSendingEmails(false);
    }
  };

  // Handle Delete Payrun API call
  const handleDeletePayrun = async () => {
    if (!deleteTargetPayrun) return;
    setIsDeleting(true);
    try {
      const res = await api.delete(`/payruns/${deleteTargetPayrun.id}`);
        if (res.data?.success) {
        toast.success(`Payrun "${deleteTargetPayrun.name}" deleted successfully!`);
        if (selectedPayrunId === deleteTargetPayrun.id) {
          openPayrunDetail(null);
          setSelectedPayrun(null);
        }
        setDeleteTargetPayrun(null);
        await fetchPayruns();
      }
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Failed to delete payrun';
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // Open Payrun Wizard
  const handleOpenCreateModal = () => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    const monthStr = String(currentMonth).padStart(2, '0');

    // Default to current month period
    const defaultStart = `${currentYear}-${monthStr}-01`;
    const lastDay = new Date(currentYear, currentMonth, 0).getDate();
    const defaultEnd = `${currentYear}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    setFormData({
      name: `Payroll — ${monthNames[currentMonth - 1]} ${currentYear}`,
      structure_id: structures[0]?.id || '',
      period_start: defaultStart,
      period_end: defaultEnd,
    });
    setWizardStep(1);
    setModalError('');
    setIsModalOpen(true);
  };

  // Handle Wizard Submission
  const handleCreatePayrun = async (e) => {
    e.preventDefault();
    if (selectedEmployeeIds.length === 0) {
      setModalError('Please select at least one employee for this payrun batch.');
      return;
    }

    setModalSubmitting(true);
    setModalError('');

    try {
      const payload = {
        name: formData.name.trim(),
        structure_id: formData.structure_id,
        period_start: formData.period_start,
        period_end: formData.period_end,
        employee_ids: selectedEmployeeIds,
      };

      const res = await api.post('/payruns', payload);
      if (res?.data?.data) {
        toast.success('Payrun batch created successfully!');
        setIsModalOpen(false);
        await fetchPayruns();
        openPayrunDetail(res.data.data.id);
      }
    } catch (err) {
      setModalError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Failed to create payrun'
      );
    } finally {
      setModalSubmitting(false);
    }
  };

  // Filtered employees in step 2
  const filteredEmployees = availableEmployees.filter((emp) => {
    const q = employeeSearch.toLowerCase().trim();
    if (!q) return true;
    const name = `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase();
    const code = (emp.employee_code || '').toLowerCase();
    const dept = (emp.department?.name || '').toLowerCase();
    return name.includes(q) || code.includes(q) || dept.includes(q);
  });

  const handleToggleEmployee = (id) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllEmployees = () => {
    if (selectedEmployeeIds.length === availableEmployees.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(availableEmployees.map((e) => e.id));
    }
  };

  // Open quick calculation modal for any payslip inside the batch
  const handleOpenCalcModal = async (row) => {
    setCalcModalSlip(row);
    setCalcModalLoading(true);
    try {
      const res = await api.get(`/payslips/${row.id}`);
      if (res?.data?.data) {
        setCalcModalSlip(res.data.data);
      }
    } catch {
      // Keep summary row fallback
    } finally {
      setCalcModalLoading(false);
    }
  };

  // Export batch payslip summary to CSV
  const handleExportBatchCsv = () => {
    if (!selectedPayrun || payslips.length === 0) {
      toast.error('No payslips to export.');
      return;
    }
    const headers = ['Employee Code', 'Employee Name', 'Department', 'Contract', 'Worked Days', 'Basic', 'Overtime Pay', 'Gross', 'Deductions', 'Net Salary', 'Status'];
    const rows = payslips.map((r) => [
      r.employee_code || '',
      r.employee_name || '',
      r.department || '',
      r.contract_ref || '',
      r.worked_days ?? 0,
      r.breakdown?.basic_salary ?? 0,
      r.breakdown?.overtime_earnings ?? 0,
      r.gross ?? r.gross_salary ?? 0,
      r.deductions ?? r.total_deductions ?? 0,
      r.net ?? r.net_salary ?? 0,
      r.status || selectedPayrun.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(selectedPayrun.name || 'payrun').replace(/[^a-z0-9_-]+/gi, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  // Download / View Payslip PDF
  const handleDownloadPdf = async (payslipId, empCode, periodStart) => {
    setDownloadingSlipId(payslipId);
    try {
      const tokenRes = await api.get(`/payslips/${payslipId}/pdf`, { responseType: 'blob' });
      const blob = new Blob([tokenRes.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const periodTag = periodStart ? `-${String(periodStart).slice(0, 10)}` : '';
      link.setAttribute('download', `payslip-${empCode || payslipId}${periodTag}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download payslip PDF');
    } finally {
      setDownloadingSlipId(null);
    }
  };

  const filteredPayslips = useMemo(() => {
    const q = payslipSearch.trim().toLowerCase();
    if (!q) return payslips;
    return payslips.filter((r) => {
      const name = String(r.employee_name || '').toLowerCase();
      const code = String(r.employee_code || '').toLowerCase();
      const dept = String(r.department || '').toLowerCase();
      const ref = String(r.contract_ref || '').toLowerCase();
      return name.includes(q) || code.includes(q) || dept.includes(q) || ref.includes(q);
    });
  }, [payslips, payslipSearch]);

  // ==========================================
  // VIEW: DETAIL
  // ==========================================
  if (selectedPayrunId) {
    if (detailLoading && !selectedPayrun) {
      return (
        <div className="payruns-page" style={{ padding: '2rem' }}>
          <Skeleton height="40px" width="200px" style={{ marginBottom: '1.5rem' }} />
          <Skeleton height="120px" style={{ marginBottom: '1.5rem' }} />
          <Skeleton height="300px" />
        </div>
      );
    }

    if (!selectedPayrun) {
      return (
        <div className="payruns-page">
          <button className="pr-back-btn" onClick={() => openPayrunDetail(null)}>
            <ChevronLeft size={16} />
            <span>All Payruns</span>
          </button>
          <EmptyState
            title="Payrun Not Found"
            description="The selected payrun could not be loaded."
            action={{ label: 'Back to Payruns', onClick: () => openPayrunDetail(null) }}
          />
        </div>
      );
    }

    const payslipCount = selectedPayrun.payslips_count ?? payslips.length;
    const grossTotalFormatted = formatINR(selectedPayrun.total_gross);
    const deductionsTotalFormatted = formatINR(selectedPayrun.total_deductions);
    const netTotalFormatted = formatINR(selectedPayrun.total_net);
    const totalOvertimeEarnings = payslips.reduce(
      (sum, r) => sum + Number(r.breakdown?.overtime_earnings || 0),
      0
    );
    const warnings = selectedPayrun.warnings || [];
    const warningsCount = warnings.length;
    const status = selectedPayrun.status || 'DRAFT';

    const structName = selectedPayrun.structure?.name || 'Standard Salary Structure';
    const structRules = selectedPayrun.structure?.rules || [];
    const periodDisplay = `${formatDateDisplay(selectedPayrun.period_start)} — ${formatDateDisplay(selectedPayrun.period_end)}`;

    return (
      <div className="payruns-page">
        {/* Back Link */}
        <button className="pr-back-btn" onClick={() => openPayrunDetail(null)}>
          <ChevronLeft size={16} />
          <span>All Payruns</span>
        </button>

        {/* Detail Header */}
        <div className="pr-header">
          <div className="pr-header__left">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <h1 className="pr-header__title">{selectedPayrun.name}</h1>
              <span className={`pr-status-pill pr-status-pill--${status.toLowerCase()}`}>
                {status}
              </span>
            </div>
            <p className="pr-header__subtitle">
              {structName} · {periodDisplay}
            </p>
          </div>

          <div className="pr-header__right" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {status === 'DRAFT' && (
              <button
                className="pr-header__btn-primary"
                onClick={() => handleStatusChange('COMPUTE')}
                disabled={actionLoading}
              >
                <Sparkles size={15} />
                <span>{actionLoading ? 'Computing...' : 'Compute Payslips'}</span>
              </button>
            )}

            {status === 'COMPUTED' && (
              <>
                <button
                  className="pr-header__btn-secondary"
                  onClick={() => handleStatusChange('COMPUTE')}
                  disabled={actionLoading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.5rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <RefreshCw size={14} />
                  <span>Recompute</span>
                </button>

                {canManagePayrun && (
                  <button
                    className="pr-header__btn-primary"
                    onClick={() => handleStatusChange('VALIDATE')}
                    disabled={actionLoading}
                  >
                    <CheckCircle2 size={15} />
                    <span>{actionLoading ? 'Validating...' : 'Validate Payrun'}</span>
                  </button>
                )}
              </>
            )}

            {status === 'VALIDATED' && canManagePayrun && (
              <button
                className="pr-header__btn-primary"
                onClick={() => handleStatusChange('MARK_PAID')}
                disabled={actionLoading}
                style={{ background: '#10b981' }}
              >
                <DollarSign size={15} />
                <span>{actionLoading ? 'Processing...' : 'Mark as Paid'}</span>
              </button>
            )}

            {status === 'PAID' && canManagePayrun && (
              <button
                className="pr-header__btn-primary"
                onClick={handleSendPayslips}
                disabled={isSendingEmails}
              >
                <Send size={15} />
                <span>{isSendingEmails ? 'Sending...' : 'Send Payslips via Email'}</span>
              </button>
            )}

            {canManagePayrun && (
              <button
                className="pr-header__btn-secondary"
                onClick={() => setDeleteTargetPayrun(selectedPayrun)}
                disabled={actionLoading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
                title="Delete this payrun batch"
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Stepper / Flow Row */}
        <div className="pr-stepper-row">
          <div className="pr-stepper-row__pills">
            <span
              className={`pr-stepper-row__pill ${
                status === 'DRAFT'
                  ? 'pr-stepper-row__pill--active-draft'
                  : 'pr-stepper-row__pill--outline'
              }`}
            >
              Draft
            </span>
            <span
              className={`pr-stepper-row__pill ${
                status === 'COMPUTED'
                  ? 'pr-stepper-row__pill--active-computed'
                  : 'pr-stepper-row__pill--outline'
              }`}
            >
              Computed
            </span>
            <span
              className={`pr-stepper-row__pill ${
                status === 'VALIDATED'
                  ? 'pr-stepper-row__pill--active-validated'
                  : 'pr-stepper-row__pill--outline'
              }`}
            >
              Validated
            </span>
            <span
              className={`pr-stepper-row__pill ${
                status === 'PAID'
                  ? 'pr-stepper-row__pill--active-paid'
                  : 'pr-stepper-row__pill--outline'
              }`}
            >
              Paid
            </span>
          </div>
          <span className="pr-stepper-row__divider">|</span>
          <span className="pr-stepper-row__subtext">
            {status === 'DRAFT' && 'Batch created. Click Compute to generate payslip lines.'}
            {status === 'COMPUTED' && 'Payslips generated with worked days & calculations. Review warnings before validation.'}
            {status === 'VALIDATED' && 'Batch validated. Ready for salary disbursement.'}
            {status === 'PAID' && 'Disbursement complete. Payslips finalized and ready for email dispatch.'}
          </span>
        </div>

        {/* Pre-finalization Warnings Banner */}
        {warningsCount > 0 && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fef3c7',
              borderRadius: '12px',
              padding: '1rem',
              marginBottom: '1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#b45309', fontWeight: 600 }}>
              <AlertCircle size={18} />
              <span>Operational Warnings Detected ({warningsCount})</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.5rem', color: '#92400e', fontSize: '0.875rem' }}>
              {warnings.map((w, idx) => (
                <li key={idx}>
                  {w.code || 'WARNING'}: {w.message || JSON.stringify(w)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Summary Stats Cards */}
        <div className="pr-summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))' }}>
          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">PAYSLIPS</span>
            <span className="pr-summary-grid__card-value">{payslipCount}</span>
          </div>

          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">GROSS TOTAL</span>
            <span className="pr-summary-grid__card-value">{grossTotalFormatted}</span>
          </div>

          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">TOTAL DEDUCTIONS</span>
            <span className="pr-summary-grid__card-value" style={{ color: '#dc2626' }}>
              -{deductionsTotalFormatted}
            </span>
          </div>

          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">OVERTIME PAY</span>
            <span className="pr-summary-grid__card-value" style={{ color: totalOvertimeEarnings > 0 ? '#2563eb' : '#64748b' }}>
              {formatINR(totalOvertimeEarnings)}
            </span>
          </div>

          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">NET TOTAL</span>
            <span className="pr-summary-grid__card-value pr-summary-grid__card-value--net">
              {netTotalFormatted}
            </span>
          </div>

          <div className="pr-summary-grid__card">
            <span className="pr-summary-grid__card-label">WARNINGS</span>
            <span
              className="pr-summary-grid__card-value"
              style={{ color: warningsCount > 0 ? '#f59e0b' : '#64748b' }}
            >
              {warningsCount}
            </span>
          </div>
        </div>

        {/* Calculation Rules & Batch Audit Bar */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '1rem 1.25rem',
            marginBottom: '1.25rem',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: '260px', flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
              <Calculator size={15} color="#2563eb" />
              <span>How This Payrun Was Calculated — {structName}</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              {structRules.length > 0 ? (
                structRules.map((r, i) => (
                  <React.Fragment key={r.id || r.code}>
                    {i > 0 && <span style={{ color: '#94a3b8' }}>→</span>}
                    <span
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        padding: '0.15rem 0.45rem',
                        fontWeight: 600,
                        color: '#334155',
                      }}
                      title={
                        r.computation_type === 'PERCENTAGE'
                          ? `${r.percentage}% of ${r.base_code || 'base'}`
                          : r.computation_type === 'FIXED'
                          ? `Fixed ₹${r.fixed_amount}`
                          : r.formula || 'Formula'
                      }
                    >
                      {r.code}
                    </span>
                  </React.Fragment>
                ))
              ) : (
                <span>Contract Monthly Wage + Attendance Days + Overtime Pay (Org Settings) − Leave &amp; Tax Deductions</span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', fontSize: '0.76rem', color: '#64748b' }}>
            {selectedPayrun.computed_at && (
              <span><strong>Computed:</strong> {formatDateTimeDisplay(selectedPayrun.computed_at)}</span>
            )}
            {selectedPayrun.validated_at && (
              <span><strong>Validated:</strong> {formatDateTimeDisplay(selectedPayrun.validated_at)}</span>
            )}
            {selectedPayrun.paid_at && (
              <span><strong>Paid:</strong> {formatDateTimeDisplay(selectedPayrun.paid_at)}</span>
            )}
            {payslips.length > 0 && (
              <button
                type="button"
                onClick={handleExportBatchCsv}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: '#0f172a',
                }}
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Payslips Table */}
        <div className="pr-table-card">
          <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#0f172a' }}>
                Included Employee Payslips ({filteredPayslips.length}{payslipSearch ? ` of ${payslips.length}` : ''})
              </h3>
              <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                Click any employee row or &ldquo;View Calc&rdquo; to inspect exact salary formulas, attendance inputs &amp; download payslip.
              </span>
            </div>

            {payslips.length > 0 && (
              <div style={{ position: 'relative', minWidth: '230px' }}>
                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  value={payslipSearch}
                  onChange={(e) => setPayslipSearch(e.target.value)}
                  placeholder="Filter employee, dept or contract..."
                  style={{
                    width: '100%',
                    padding: '0.45rem 0.75rem 0.45rem 2rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                  }}
                />
              </div>
            )}
          </div>

          {filteredPayslips.length === 0 ? (
            <div style={{ padding: '3rem 1rem' }}>
              <EmptyState
                icon={FileText}
                title={status === 'DRAFT' ? 'Payslips Not Computed Yet' : 'No Payslips Found'}
                description={
                  status === 'DRAFT'
                    ? 'Click the "Compute Payslips" button above to evaluate active contracts, attendance, overtime, and salary rules.'
                    : 'No payslip records matched this filter.'
                }
              />
            </div>
          ) : (
            <div className="pr-table-card__table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Contract</th>
                    <th>Worked Days</th>
                    <th>Basic + Allow.</th>
                    <th>Overtime</th>
                    <th>Gross</th>
                    <th>Deductions</th>
                    <th>Net</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayslips.map((row) => {
                    const empName =
                      row.employee_name ||
                      (row.employee
                        ? `${row.employee.first_name || row.employee.firstName || ''} ${
                            row.employee.last_name || row.employee.lastName || ''
                          }`.trim()
                        : '') ||
                      'Employee';
                    const empCode =
                      row.employee_code ||
                      row.employee?.employee_code ||
                      row.employee?.employeeCode ||
                      '';
                    const contractRef =
                      row.contract_ref ||
                      row.contract?.contract_ref ||
                      row.contract?.contractRef ||
                      '—';
                    const worked = `${row.worked_days ?? 0} days`;
                    const basicAndAllow =
                      Number(row.breakdown?.basic_salary || 0) +
                      Number(row.breakdown?.hra || 0) +
                      Number(row.breakdown?.allowances || 0) +
                      Number(row.breakdown?.bonus_earnings || 0);
                    const otAmt = Number(row.breakdown?.overtime_earnings || 0);
                    const gross = formatINR(row.gross ?? row.gross_salary ?? 0);
                    const ded = formatINR(row.deductions ?? row.total_deductions ?? 0);
                    const net = formatINR(row.net ?? row.net_salary ?? 0);
                    const pStatus = row.status || status;

                    return (
                      <tr
                        key={row.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => navigate(`/payruns/${row.id}`, { state: { payrunId: selectedPayrunId } })}
                      >
                        <td className="pr-cell--emp">
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{empName}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {[empCode, row.department].filter(Boolean).join(' · ')}
                          </div>
                        </td>
                        <td className="pr-cell--contract">{contractRef}</td>
                        <td className="pr-cell--days">{worked}</td>
                        <td>{formatINR(basicAndAllow)}</td>
                        <td style={{ color: otAmt > 0 ? '#2563eb' : '#94a3b8', fontWeight: otAmt > 0 ? 600 : 400 }}>
                          {otAmt > 0 ? formatINR(otAmt) : '—'}
                        </td>
                        <td className="pr-cell--gross">{gross}</td>
                        <td className="pr-cell--deductions" style={{ color: '#dc2626' }}>
                          -{ded}
                        </td>
                        <td className="pr-cell--net" style={{ fontWeight: 700, color: '#059669' }}>
                          {net}
                        </td>
                        <td>
                          <span
                            className={`pr-status-pill pr-status-pill--${pStatus.toLowerCase()}`}
                          >
                            {pStatus}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCalcModal(row);
                              }}
                              title="Inspect salary calculation breakdown"
                              style={{
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                borderRadius: '6px',
                                padding: '0.38rem 0.58rem',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                color: '#1d4ed8',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                              }}
                            >
                              <Eye size={13} />
                              <span>Calc</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadPdf(row.id, empCode, row.period_start);
                              }}
                              disabled={downloadingSlipId === row.id}
                              title="Download PDF Payslip"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '6px',
                                padding: '0.38rem 0.58rem',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                color: '#334155',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                              }}
                            >
                              <Download size={13} />
                              <span>{downloadingSlipId === row.id ? '...' : 'PDF'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inline Payslip Calculation Breakdown Modal */}
        {calcModalSlip && (
          <div className="pr-modal-backdrop" onClick={() => setCalcModalSlip(null)}>
            <div className="pr-modal" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
              <div className="pr-modal__header">
                <div>
                  <h2 className="pr-modal__header-title">
                    {calcModalSlip.employee_name} ({calcModalSlip.employee_code})
                  </h2>
                  <p className="pr-modal__header-subtitle">
                    {calcModalSlip.department || 'General'} · {calcModalSlip.designation || 'Staff'} · Period:{' '}
                    {formatDateDisplay(calcModalSlip.period_start)} → {formatDateDisplay(calcModalSlip.period_end)}
                  </p>
                </div>
                <button className="pr-modal__header-close" onClick={() => setCalcModalSlip(null)} aria-label="Close modal">
                  <X size={18} />
                </button>
              </div>

              <div className="pr-modal__body" style={{ display: 'grid', gap: '1rem', maxHeight: '72vh', overflowY: 'auto' }}>
                {calcModalLoading ? (
                  <Skeleton height="180px" />
                ) : (
                  <>
                    {/* Calculation Inputs Strip */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                        gap: '0.65rem',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '0.8rem',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Contract Monthly Wage</div>
                        <strong>
                          {calcModalSlip.calculation_inputs?.contract_wage != null
                            ? formatINR(calcModalSlip.calculation_inputs.contract_wage)
                            : '—'}
                        </strong>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Present / Period Days</div>
                        <strong>
                          {calcModalSlip.present_days ?? calcModalSlip.worked_days ?? 0} / {calcModalSlip.working_days ?? 30} days
                        </strong>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Worked / OT Hours</div>
                        <strong>
                          {calcModalSlip.calculation_inputs?.worked_hours ?? 0}h /{' '}
                          <span style={{ color: '#2563eb' }}>+{calcModalSlip.calculation_inputs?.overtime_hours ?? 0}h OT</span>
                        </strong>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Approved Leave Days</div>
                        <strong>{calcModalSlip.leave_days ?? 0} days</strong>
                      </div>
                    </div>

                    {/* Rule-by-rule Execution Table */}
                    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Rule / Component</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>Category</th>
                            <th style={{ padding: '0.6rem 0.75rem' }}>How Calculated</th>
                            <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(calcModalSlip.lines || [])
                            .filter((l) => l.category !== 'GROSS' && l.category !== 'NET')
                            .map((line) => {
                              const isDed = line.category === 'DEDUCTION' || line.category === 'EMPLOYER_CONTRIB';
                              return (
                                <tr key={`${line.code}-${line.sequence}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '0.55rem 0.75rem' }}>
                                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{line.name}</div>
                                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontFamily: 'monospace' }}>{line.code}</div>
                                  </td>
                                  <td style={{ padding: '0.55rem 0.75rem', fontSize: '0.75rem', color: '#475569' }}>{line.category}</td>
                                  <td style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', color: '#334155' }}>
                                    {line.calculation_explanation || line.formula || line.computation_type}
                                  </td>
                                  <td
                                    style={{
                                      padding: '0.55rem 0.75rem',
                                      textAlign: 'right',
                                      fontWeight: 600,
                                      color: isDed ? '#dc2626' : '#0f172a',
                                    }}
                                  >
                                    {isDed ? `-${formatINR(Math.abs(line.amount))}` : formatINR(line.amount)}
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals Strip */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                      <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>GROSS EARNINGS</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{formatINR(calcModalSlip.gross)}</div>
                      </div>
                      <div style={{ background: '#fef2f2', padding: '0.75rem', borderRadius: '8px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.72rem', color: '#b91c1c' }}>DEDUCTIONS</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#dc2626' }}>-{formatINR(calcModalSlip.deductions)}</div>
                      </div>
                      <div style={{ background: '#ecfdf5', padding: '0.75rem', borderRadius: '8px', textAlign: 'center', border: '1px solid #a7f3d0' }}>
                        <div style={{ fontSize: '0.72rem', color: '#047857' }}>NET TAKE-HOME</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#059669' }}>{formatINR(calcModalSlip.net)}</div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="pr-modal__footer">
                <button
                  type="button"
                  className="pr-modal__footer-cancel"
                  onClick={() => navigate(`/payruns/${calcModalSlip.id}`, { state: { payrunId: selectedPayrunId } })}
                >
                  Open Full Printable View
                </button>
                <button
                  type="button"
                  className="pr-modal__footer-save"
                  onClick={() => handleDownloadPdf(calcModalSlip.id, calcModalSlip.employee_code, calcModalSlip.period_start)}
                  disabled={downloadingSlipId === calcModalSlip.id}
                >
                  {downloadingSlipId === calcModalSlip.id ? 'Generating PDF...' : 'Download PDF Payslip'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW: LIST / GRID
  // ==========================================
  return (
    <div className="payruns-page">
      {/* Header */}
      <div className="pr-header">
        <div className="pr-header__left">
          <h1 className="pr-header__title">Payruns</h1>
          <p className="pr-header__subtitle">
            Manage monthly payroll batches, compute employee earnings, and issue payslips.
          </p>
        </div>
         <div className="pr-header__right">
          <button className="pr-header__btn-primary" onClick={handleOpenCreateModal}>
            <Plus size={16} />
            <span>New Payrun</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="pr-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} style={{ background: '#fff', padding: '1.5rem', borderRadius: '16px', border: '1px solid #f1f5f9' }}>
              <Skeleton height="24px" width="60%" style={{ marginBottom: '1rem' }} />
              <Skeleton height="16px" width="40%" style={{ marginBottom: '1.5rem' }} />
              <Skeleton height="60px" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && payruns.length === 0 && (
        <div style={{ background: '#fff', borderRadius: '16px', padding: '3rem 1.5rem', border: '1px solid #f1f5f9' }}>
          <EmptyState
            icon={Calendar}
            title="No Payruns Created Yet"
            description="Start by creating a new payrun batch for your employees."
            action={{
              label: 'Create First Payrun',
              onClick: handleOpenCreateModal,
            }}
          />
        </div>
      )}

      {/* Payrun Cards Grid */}
      {!loading && payruns.length > 0 && (
        <div className="pr-grid">
          {payruns.map((payrun) => {
            const netStr = formatLakhs(payrun.total_net);
            const pCount = payrun.payslips_count ?? 0;
            const warnings = payrun.warnings_count ?? (payrun.warnings ? payrun.warnings.length : 0);
            const status = payrun.status || 'DRAFT';

            return (
              <div
                key={payrun.id}
                className="pr-card"
                onClick={() => openPayrunDetail(payrun.id)}
              >
                {/* Top Row: Icon + Title + Status */}
                <div className="pr-card__top">
                  <div className="pr-card__brand-group">
                    <div className="pr-card__icon">
                      <Calendar size={20} />
                    </div>
                    <div className="pr-card__title-wrap">
                      <h3 className="pr-card__title">{payrun.name}</h3>
                      <p className="pr-card__type">
                        {payrun.structure?.name || 'Standard Salary Structure'} · {formatDateDisplay(payrun.period_start)} – {formatDateDisplay(payrun.period_end)}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className={`pr-status-pill pr-status-pill--${status.toLowerCase()}`}>
                      {status}
                    </span>
                    {canManagePayrun && (
                      <button
                        className="pr-card__delete-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetPayrun(payrun);
                        }}
                        title={`Delete ${payrun.name}`}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          borderRadius: '6px',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.color = '#dc2626';
                          e.currentTarget.style.background = '#fef2f2';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.color = '#94a3b8';
                          e.currentTarget.style.background = 'none';
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* 3 Stats Boxes */}
                <div className="pr-card__stats">
                  <div className="pr-card__stat">
                    <span className="pr-card__stat-value">{pCount}</span>
                    <span className="pr-card__stat-label">PAYSLIPS</span>
                  </div>

                  <div className="pr-card__stat">
                    <span className="pr-card__stat-value">{netStr}</span>
                    <span className="pr-card__stat-label">NET TOTAL</span>
                  </div>

                  <div className="pr-card__stat">
                    <span
                      className="pr-card__stat-value"
                      style={{ color: warnings > 0 ? '#f59e0b' : 'inherit' }}
                    >
                      {warnings}
                    </span>
                    <span className="pr-card__stat-label">WARNINGS</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2-Step Payrun Wizard Modal */}
      {isModalOpen && (
        <div className="pr-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div
            className="pr-modal"
            style={{ maxWidth: wizardStep === 2 ? '680px' : '540px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pr-modal__header">
              <div>
                <h2 className="pr-modal__header-title">Create New Payrun Batch</h2>
                <p className="pr-modal__header-subtitle">
                  Step {wizardStep} of 2 — {wizardStep === 1 ? 'Scope & Period' : 'Select Employees'}
                </p>
              </div>
              <button className="pr-modal__header-close" onClick={() => setIsModalOpen(false)} aria-label="Close modal">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePayrun}>
              <div className="pr-modal__body">
                {modalError && (
                  <div className="pr-modal__error-box">
                    <AlertCircle size={16} />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* STEP 1: Scope & Dates */}
                {wizardStep === 1 && (
                  <>
                    <div className="pr-modal__field">
                      <label>Payrun Batch Name *</label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Payroll — October 2026"
                        autoFocus
                      />
                    </div>

                    <div className="pr-modal__field">
                      <label>Salary Structure Model *</label>
                      <select
                        value={formData.structure_id}
                        onChange={(e) => setFormData({ ...formData, structure_id: e.target.value })}
                        required
                      >
                        {structures.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}) {s.is_default ? '— Default' : ''}
                          </option>
                        ))}
                      </select>
                      <span className="pr-modal__field-hint">
                        Defines salary components, calculations, and statutory deductions.
                      </span>
                    </div>

                    <div className="pr-modal__field-row">
                      <div className="pr-modal__field">
                        <label>Period Start Date *</label>
                        <input
                          type="date"
                          required
                          value={formData.period_start}
                          onChange={(e) => setFormData({ ...formData, period_start: e.target.value })}
                        />
                      </div>
                      <div className="pr-modal__field">
                        <label>Period End Date *</label>
                        <input
                          type="date"
                          required
                          value={formData.period_end}
                          onChange={(e) => setFormData({ ...formData, period_end: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 2: Employee Selection */}
                {wizardStep === 2 && (
                  <>
                    <div className="pr-modal__emp-header">
                      <span className="pr-modal__emp-header-count">
                        Selected: {selectedEmployeeIds.length} of {availableEmployees.length} active staff
                      </span>
                      <button
                        type="button"
                        onClick={handleSelectAllEmployees}
                        className="pr-modal__emp-header-btn"
                      >
                        {selectedEmployeeIds.length === availableEmployees.length ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div className="pr-modal__search-wrap">
                      <input
                        type="text"
                        placeholder="Search employees by name or code..."
                        value={employeeSearch}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                        autoFocus
                      />
                    </div>

                    <div className="pr-modal__emp-list">
                      {availableEmployees.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                          No active employees found.
                        </div>
                      ) : (
                        availableEmployees
                          .filter((e) => {
                            if (!employeeSearch.trim()) return true;
                            const q = employeeSearch.toLowerCase();
                            const name = `${e.first_name || e.firstName || ''} ${e.last_name || e.lastName || ''}`.toLowerCase();
                            const code = (e.employee_code || e.employeeCode || '').toLowerCase();
                            return name.includes(q) || code.includes(q);
                          })
                          .map((emp) => {
                            const isSelected = selectedEmployeeIds.includes(emp.id);
                            const name = `${emp.first_name || emp.firstName || ''} ${emp.last_name || emp.lastName || ''}`;
                            const code = emp.employee_code || emp.employeeCode || '';
                            const wage = emp.wage || emp.contracts?.[0]?.wage;

                            return (
                              <div
                                key={emp.id}
                                onClick={() => handleToggleEmployee(emp.id)}
                                className={`pr-modal__emp-item ${isSelected ? 'pr-modal__emp-item--selected' : ''}`}
                              >
                                <div className="pr-modal__emp-item-info">
                                  {isSelected ? (
                                    <CheckSquare size={16} color="#2357fe" />
                                  ) : (
                                    <Square size={16} color="#94a3b8" />
                                  )}
                                  <div>
                                    <span className="pr-modal__emp-item-name">{name}</span>
                                    <span className="pr-modal__emp-item-code">({code})</span>
                                    {emp.department?.name && (
                                      <span style={{ fontSize: '0.72rem', color: '#64748b', marginLeft: '6px' }}>
                                        · {emp.department.name}
                                      </span>
                                    )}
                                    {emp.has_active_contract === false && (
                                      <span
                                        style={{
                                          marginLeft: '8px',
                                          fontSize: '0.68rem',
                                          fontWeight: 600,
                                          background: '#fef3c7',
                                          color: '#92400e',
                                          padding: '0.1rem 0.4rem',
                                          borderRadius: '999px',
                                        }}
                                      >
                                        No Active Contract
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {wage && (
                                  <span className="pr-modal__emp-item-wage">
                                    ₹{Number(wage).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            );
                          })
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="pr-modal__footer">
                {wizardStep === 1 ? (
                  <>
                    <button
                      type="button"
                      className="pr-modal__footer-cancel"
                      onClick={() => setIsModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="pr-modal__footer-save"
                      onClick={handleContinueToEmployees}
                      disabled={eligibilityLoading}
                    >
                      {eligibilityLoading ? 'Checking Active Staff...' : 'Continue to Employees →'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="pr-modal__footer-cancel"
                      onClick={() => {
                        setModalError('');
                        setWizardStep(1);
                      }}
                    >
                      ← Back to Scope
                    </button>
                    <button
                      type="submit"
                      className="pr-modal__footer-save"
                      disabled={modalSubmitting || selectedEmployeeIds.length === 0}
                    >
                      {modalSubmitting ? 'Creating Payrun...' : `Create Payrun (${selectedEmployeeIds.length} Staff)`}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetPayrun && (
        <div className="pr-modal-backdrop" onClick={() => !isDeleting && setDeleteTargetPayrun(null)}>
          <div
            className="pr-modal"
            style={{ maxWidth: '420px', textAlign: 'center', padding: '2rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem', color: '#dc2626' }}>
              <AlertCircle size={44} strokeWidth={1.75} />
            </div>
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.2rem', color: '#0f172a', fontWeight: 700 }}>
              Delete Payrun Batch?
            </h3>
            <p style={{ margin: '0 0 1.5rem 0', color: '#64748b', fontSize: '0.875rem', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{deleteTargetPayrun.name}</strong>? All generated payslips and lines associated with this batch will be permanently removed.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                type="button"
                className="pr-modal__footer-cancel"
                onClick={() => setDeleteTargetPayrun(null)}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pr-modal__footer-save"
                style={{ background: '#dc2626' }}
                onClick={handleDeletePayrun}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete Payrun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
