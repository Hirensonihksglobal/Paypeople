import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { api } from '../../../lib/api.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuTabs from '../../../components/ui/NeuTabs.jsx';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import './AdvancesPage.scss';

function formatINR(val) {
  if (val === null || val === undefined || isNaN(val)) return '₹0';
  return `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export default function AdvancesPage() {
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);

  const isHrOrAdmin = [
    'ADMIN',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_MANAGER',
    'HR_PAYROLL_MANAGER',
  ].includes(user?.role);

  const isFinance = [
    'ADMIN',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
  ].includes(user?.role);

  const [activeTab, setActiveTab] = useState('my');
  const [loading, setLoading] = useState(true);

  // Data states
  const [myAdvances, setMyAdvances] = useState([]);
  const [teamAdvances, setTeamAdvances] = useState([]);
  const [financeAdvances, setFinanceAdvances] = useState([]);
  const [advanceTypes, setAdvanceTypes] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [summary, setSummary] = useState({ totalDisbursed: 0, totalOutstanding: 0, totalRepaid: 0, activeCount: 0 });
  const [reportData, setReportData] = useState(null);

  // Modals
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [requestForm, setRequestForm] = useState({
    typeId: '',
    requestedAmount: '',
    installmentCount: 3,
    repaymentMethod: 'SALARY_DEDUCTION',
    repaymentStartDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toISOString().slice(0, 10),
    reason: '',
  });

  // Schedule View Modal
  const [selectedAdvance, setSelectedAdvance] = useState(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);

  // Disburse Modal
  const [disburseAdvId, setDisburseAdvId] = useState(null);
  const [disburseForm, setDisburseForm] = useState({
    disbursedAmount: '',
    installmentCount: 3,
    repaymentStartDate: '',
    disbursementReference: '',
    notes: '',
  });
  const [isDisburseModalOpen, setIsDisburseModalOpen] = useState(false);

  // Repay Modal
  const [repayAdvId, setRepayAdvId] = useState(null);
  const [repayForm, setRepayForm] = useState({
    amount: '',
    notes: 'Direct cash / UPI settlement',
  });
  const [isRepayModalOpen, setIsRepayModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // Type Add / Edit Modal
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [typeForm, setTypeForm] = useState({
    name: '',
    code: '',
    description: '',
    maxAmount: '',
    maxSalaryMultiple: '1',
    maxInstallments: '6',
    interestRate: '0',
    isActive: true,
  });

  // Advance Policy Edit Modal
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    maxAdvanceAmount: '',
    maxInstallmentsAllowed: 12,
    minMonthsOfService: 3,
    allowConcurrentAdvances: false,
    autoDeductFromPayroll: true,
  });

  const tabs = useMemo(() => {
    const list = [{ id: 'my', label: 'My Advances', badge: myAdvances.length }];
    list.push({ id: 'team', label: 'Team Requests', badge: teamAdvances.length });
    if (isFinance) {
      list.push({ id: 'finance', label: 'Disbursement & Recovery', badge: financeAdvances.length });
    }
    list.push({
      id: 'types',
      label: isHrOrAdmin ? 'Advance Types & Policy' : 'Advance Types & Limits',
      badge: advanceTypes.length > 0 ? advanceTypes.length : undefined,
    });
    if (isHrOrAdmin) {
      list.push({ id: 'reports', label: 'Advances Ledger & Report' });
    }
    return list;
  }, [myAdvances.length, teamAdvances.length, financeAdvances.length, isFinance, isHrOrAdmin, advanceTypes.length]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [myRes, teamRes, finRes, typRes, polRes, repRes] = await Promise.all([
        api.get('/advances', { params: { view: 'my' } }).catch(() => ({ data: { data: { advances: [], summary: {} } } })),
        api.get('/advances', { params: { view: 'team', status: 'PENDING_MANAGER' } }).catch(() => ({ data: { data: { advances: [] } } })),
        isFinance ? api.get('/advances', { params: { view: 'all' } }).catch(() => ({ data: { data: { advances: [] } } })) : Promise.resolve({ data: { data: { advances: [] } } }),
        api.get('/advances/types').catch(() => ({ data: { data: [] } })),
        api.get('/advances/policy').catch(() => ({ data: { data: {} } })),
        isHrOrAdmin ? api.get('/advances/reports').catch(() => ({ data: { data: null } })) : Promise.resolve({ data: { data: null } }),
      ]);

      setMyAdvances(myRes.data?.data?.advances || []);
      setSummary(myRes.data?.data?.summary || { totalDisbursed: 0, totalOutstanding: 0, totalRepaid: 0, activeCount: 0 });
      setTeamAdvances(teamRes.data?.data?.advances || []);
      setFinanceAdvances(finRes.data?.data?.advances || []);

      const rawTypes = typRes.data?.data;
      const loadedTypes = Array.isArray(rawTypes)
        ? rawTypes
        : (rawTypes?.types || typRes.data?.types || []);
      setAdvanceTypes(loadedTypes);

      const rawPolicy = polRes.data?.data;
      const loadedPolicy =
        rawPolicy?.policy ||
        (rawPolicy && typeof rawPolicy === 'object' && !Array.isArray(rawPolicy) ? rawPolicy : polRes.data?.policy || null);
      setPolicy(loadedPolicy);
      setReportData(repRes.data?.data || null);

      if (loadedTypes.length && !requestForm.typeId) {
        setRequestForm((prev) => ({ ...prev, typeId: loadedTypes[0].id }));
      }
    } catch (err) {
      toast.show('Failed to load advance records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isFinance, isHrOrAdmin, toast, requestForm.typeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRequestAdvance(e) {
    e.preventDefault();
    if (!requestForm.typeId || !requestForm.requestedAmount || !requestForm.reason.trim()) {
      toast.show('Please complete all required fields.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/advances', {
        ...requestForm,
        requestedAmount: Number(requestForm.requestedAmount),
        installmentCount: Number(requestForm.installmentCount),
      });
      toast.show('Advance request submitted successfully!', 'success');
      setIsRequestModalOpen(false);
      setRequestForm({
        typeId: advanceTypes[0]?.id || '',
        requestedAmount: '',
        installmentCount: 3,
        repaymentMethod: 'SALARY_DEDUCTION',
        repaymentStartDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toISOString().slice(0, 10),
        reason: '',
      });
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to submit advance request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManagerApprove(advanceId) {
    try {
      await api.post(`/advances/${advanceId}/manager-action`, {
        action: 'APPROVE',
        notes: 'Approved advance request.',
      });
      toast.show('Advance request approved by manager!', 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to approve advance.', 'error');
    }
  }

  async function handleManagerReject(advanceId) {
    const reason = prompt('Enter rejection reason:');
    if (!reason?.trim()) return;
    try {
      await api.post(`/advances/${advanceId}/manager-action`, {
        action: 'REJECT',
        reason: reason.trim(),
      });
      toast.show('Advance request rejected.', 'info');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to reject advance.', 'error');
    }
  }

  async function handleFinanceApprove(advanceId, amount, count) {
    try {
      await api.post(`/advances/${advanceId}/finance-action`, {
        action: 'APPROVE',
        approvedAmount: amount,
        installmentCount: count,
      });
      toast.show('Advance approved by Finance!', 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to approve advance.', 'error');
    }
  }

  function handleOpenDisburse(advance) {
    setDisburseAdvId(advance.id);
    setDisburseForm({
      disbursedAmount: String(advance.approvedAmount || advance.requestedAmount),
      installmentCount: advance.installmentCount || 3,
      repaymentStartDate: advance.repaymentStartDate ? advance.repaymentStartDate.slice(0, 10) : new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toISOString().slice(0, 10),
      disbursementReference: `NEFT-DISB-${Date.now().toString().slice(-6)}`,
      notes: 'Disbursed via corporate payroll account',
    });
    setIsDisburseModalOpen(true);
  }

  async function handleConfirmDisburse(e) {
    e.preventDefault();
    try {
      await api.post(`/advances/${disburseAdvId}/disburse`, {
        disbursedAmount: Number(disburseForm.disbursedAmount),
        installmentCount: Number(disburseForm.installmentCount),
        repaymentStartDate: disburseForm.repaymentStartDate,
        disbursementReference: disburseForm.disbursementReference.trim(),
        notes: disburseForm.notes.trim(),
      });
      toast.show('Advance disbursed and repayment installments generated!', 'success');
      setIsDisburseModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to disburse advance.', 'error');
    }
  }

  function handleOpenRepay(advance) {
    setRepayAdvId(advance.id);
    setRepayForm({
      amount: String(advance.outstandingAmount || ''),
      notes: 'Early payment cash settlement',
    });
    setIsRepayModalOpen(true);
  }

  async function handleConfirmRepay(e) {
    e.preventDefault();
    if (!repayForm.amount || Number(repayForm.amount) <= 0) {
      toast.show('Please enter a valid repayment amount.', 'error');
      return;
    }
    try {
      await api.post(`/advances/${repayAdvId}/repay`, {
        amount: Number(repayForm.amount),
        notes: repayForm.notes.trim(),
      });
      toast.show('Repayment recorded successfully!', 'success');
      setIsRepayModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to record repayment.', 'error');
    }
  }

  function handleOpenAddType() {
    setEditingType(null);
    setTypeForm({
      name: '',
      code: '',
      description: '',
      maxAmount: '',
      maxSalaryMultiple: '1',
      maxInstallments: '6',
      interestRate: '0',
      isActive: true,
    });
    setIsTypeModalOpen(true);
  }

  function handleOpenEditType(type) {
    setEditingType(type);
    setTypeForm({
      name: type.name || '',
      code: type.code || '',
      description: type.description || '',
      maxAmount: type.maxAmount ? String(type.maxAmount) : '',
      maxSalaryMultiple: type.maxSalaryMultiple ? String(type.maxSalaryMultiple) : '1',
      maxInstallments: type.maxInstallments ? String(type.maxInstallments) : '6',
      interestRate: type.interestRate ? String(type.interestRate) : '0',
      isActive: Boolean(type.isActive),
    });
    setIsTypeModalOpen(true);
  }

  async function handleSaveType(e) {
    e.preventDefault();
    if (!typeForm.name.trim()) {
      toast.show('Type name is required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: typeForm.name.trim(),
        code: typeForm.code.trim() || undefined,
        description: typeForm.description.trim() || null,
        maxAmount: typeForm.maxAmount ? Number(typeForm.maxAmount) : null,
        maxSalaryMultiple: typeForm.maxSalaryMultiple ? Number(typeForm.maxSalaryMultiple) : null,
        maxInstallments: typeForm.maxInstallments ? Number(typeForm.maxInstallments) : 6,
        interestRate: typeForm.interestRate ? Number(typeForm.interestRate) : 0,
        isActive: Boolean(typeForm.isActive),
      };

      if (editingType) {
        await api.put(`/advances/types/${editingType.id}`, payload);
        toast.show(`Advance type "${typeForm.name}" updated successfully!`, 'success');
      } else {
        await api.post('/advances/types', payload);
        toast.show(`Advance type "${typeForm.name}" created successfully!`, 'success');
      }
      setIsTypeModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to save advance type.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTypeStatus(type) {
    try {
      await api.put(`/advances/types/${type.id}`, {
        isActive: !type.isActive,
      });
      toast.show(`Advance type "${type.name}" ${type.isActive ? 'deactivated' : 'activated'} successfully!`, 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to toggle type status.', 'error');
    }
  }

  function handleOpenEditPolicy() {
    if (!policy) return;
    setPolicyForm({
      maxAdvanceAmount: policy.maxAdvanceAmount ? String(policy.maxAdvanceAmount) : '',
      maxInstallmentsAllowed: policy.maxInstallmentsAllowed || 12,
      minMonthsOfService: policy.minMonthsOfService || 3,
      allowConcurrentAdvances: Boolean(policy.allowConcurrentAdvances),
      autoDeductFromPayroll: Boolean(policy.autoDeductFromPayroll),
    });
    setIsPolicyModalOpen(true);
  }

  async function handleSavePolicy(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        maxAdvanceAmount: policyForm.maxAdvanceAmount ? Number(policyForm.maxAdvanceAmount) : null,
        maxInstallmentsAllowed: Number(policyForm.maxInstallmentsAllowed),
        minMonthsOfService: Number(policyForm.minMonthsOfService),
        allowConcurrentAdvances: Boolean(policyForm.allowConcurrentAdvances),
        autoDeductFromPayroll: Boolean(policyForm.autoDeductFromPayroll),
      };

      await api.put('/advances/policy', payload);
      toast.show('Advance policy updated successfully!', 'success');
      setIsPolicyModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to update advance policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function openScheduleDetail(advanceId) {
    try {
      const res = await api.get(`/advances/${advanceId}`);
      setSelectedAdvance(res.data.data);
      setIsScheduleModalOpen(true);
    } catch (err) {
      toast.show('Failed to fetch advance schedules.', 'error');
    }
  }

  function getStatusBadge(status) {
    switch (status) {
      case 'SUBMITTED':
      case 'PENDING_MANAGER':
        return <NeuBadge variant="warning">Pending Manager</NeuBadge>;
      case 'PENDING_FINANCE':
        return <NeuBadge variant="warning">Pending Finance</NeuBadge>;
      case 'APPROVED':
        return <NeuBadge variant="primary">Approved</NeuBadge>;
      case 'DISBURSED':
        return <NeuBadge variant="info">Disbursed (Active)</NeuBadge>;
      case 'PARTIALLY_REPAID':
        return <NeuBadge variant="warning">Partially Repaid</NeuBadge>;
      case 'FULLY_REPAID':
        return <NeuBadge variant="success">Fully Repaid</NeuBadge>;
      case 'REJECTED':
        return <NeuBadge variant="danger">Rejected</NeuBadge>;
      default:
        return <NeuBadge>{status}</NeuBadge>;
    }
  }

  function downloadCSV() {
    if (!reportData?.byDepartment) return;
    const rows = [
      ['Department', 'Total Disbursed', 'Total Outstanding', 'Active Advance Count'],
      ...reportData.byDepartment.map((d) => [d.department, d.disbursed, d.outstanding, d.count]),
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Advances_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="advances-page">
      {/* Header */}
      <div className="advances-page__header">
        <div>
          <h1 className="advances-page__title">Employee Advances & Loans</h1>
          <p className="advances-page__subtitle">
            Request salary advances, manage approvals, schedule repayment installments, and track deductions.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <NeuButton
            variant="primary"
            size="md"
            onClick={() => setIsRequestModalOpen(true)}
            icon="+"
          >
            Request Advance
          </NeuButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="advances-page__kpis">
        <div className="advances-page__kpi-card">
          <div className="advances-page__kpi-icon advances-page__kpi-icon--disbursed">
            💰
          </div>
          <div className="advances-page__kpi-body">
            <span className="advances-page__kpi-value">{formatINR(summary.totalDisbursed)}</span>
            <span className="advances-page__kpi-label">Total Disbursed</span>
          </div>
        </div>

        <div className="advances-page__kpi-card">
          <div className="advances-page__kpi-icon advances-page__kpi-icon--outstanding">
            📉
          </div>
          <div className="advances-page__kpi-body">
            <span className="advances-page__kpi-value">{formatINR(summary.totalOutstanding)}</span>
            <span className="advances-page__kpi-label">Outstanding Balance</span>
          </div>
        </div>

        <div className="advances-page__kpi-card">
          <div className="advances-page__kpi-icon advances-page__kpi-icon--repaid">
            🔄
          </div>
          <div className="advances-page__kpi-body">
            <span className="advances-page__kpi-value">{formatINR(summary.totalRepaid)}</span>
            <span className="advances-page__kpi-label">Total Recovered</span>
          </div>
        </div>

        <div className="advances-page__kpi-card">
          <div className="advances-page__kpi-icon advances-page__kpi-icon--active">
            ⏳
          </div>
          <div className="advances-page__kpi-body">
            <span className="advances-page__kpi-value">{summary.activeCount}</span>
            <span className="advances-page__kpi-label">Active Advances</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <NeuTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} style={{ marginBottom: '1.5rem' }} />

      {/* Tab 1: My Advances */}
      {activeTab === 'my' && (
        <div className="advances-page__table-wrapper">
          <table className="advances-page__table">
            <thead>
              <tr>
                <th>Advance #</th>
                <th>Type</th>
                <th>Requested</th>
                <th>Disbursed</th>
                <th>Repaid</th>
                <th>Outstanding</th>
                <th>Status</th>
                <th>Schedule</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding: '2rem' }}>
                    <Skeleton height="35px" width="100%" />
                  </td>
                </tr>
              ) : myAdvances.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <EmptyState
                      icon="💳"
                      title="No Advance Records"
                      description="You do not have any active or past employee advances."
                    />
                  </td>
                </tr>
              ) : (
                myAdvances.map((adv) => (
                  <tr key={adv.id}>
                    <td><strong>{adv.advanceNumber}</strong></td>
                    <td><NeuBadge variant="info">{adv.type?.name}</NeuBadge></td>
                    <td>{formatINR(adv.requestedAmount)}</td>
                    <td>{formatINR(adv.disbursedAmount || 0)}</td>
                    <td>{formatINR(adv.repaidAmount || 0)}</td>
                    <td><strong style={{ color: adv.outstandingAmount > 0 ? '#b91c1c' : '#15803d' }}>{formatINR(adv.outstandingAmount || 0)}</strong></td>
                    <td>{getStatusBadge(adv.status)}</td>
                    <td>
                      <NeuButton size="sm" variant="ghost" onClick={() => openScheduleDetail(adv.id)}>
                        Installments ({adv.schedules?.length || 0})
                      </NeuButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Team Requests (Managers & HR) */}
      {activeTab === 'team' && (
        <div className="advances-page__table-wrapper">
          <table className="advances-page__table">
            <thead>
              <tr>
                <th>Advance #</th>
                <th>Employee</th>
                <th>Department</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Installments</th>
                <th>Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teamAdvances.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <EmptyState
                      icon="🎉"
                      title="All Clear!"
                      description="No pending advance requests from your team members require review."
                    />
                  </td>
                </tr>
              ) : (
                teamAdvances.map((adv) => (
                  <tr key={adv.id}>
                    <td><strong>{adv.advanceNumber}</strong></td>
                    <td>
                      <div><strong>{adv.employee?.firstName} {adv.employee?.lastName}</strong></div>
                      <small style={{ color: '#64748b' }}>{adv.employee?.employeeCode}</small>
                    </td>
                    <td>{adv.employee?.department?.name || '—'}</td>
                    <td><NeuBadge variant="info">{adv.type?.name}</NeuBadge></td>
                    <td><strong>{formatINR(adv.requestedAmount)}</strong></td>
                    <td>{adv.installmentCount} month(s)</td>
                    <td style={{ maxWidth: '200px' }}>{adv.reason}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <NeuButton size="sm" variant="primary" onClick={() => handleManagerApprove(adv.id)}>
                          Approve
                        </NeuButton>
                        <NeuButton size="sm" variant="danger" onClick={() => handleManagerReject(adv.id)}>
                          Reject
                        </NeuButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Disbursement & Recovery (Finance) */}
      {activeTab === 'finance' && isFinance && (
        <div className="advances-page__table-wrapper">
          <table className="advances-page__table">
            <thead>
              <tr>
                <th>Advance #</th>
                <th>Employee</th>
                <th>Type</th>
                <th>Requested</th>
                <th>Disbursed</th>
                <th>Outstanding</th>
                <th>Status</th>
                <th>Finance Actions</th>
              </tr>
            </thead>
            <tbody>
              {financeAdvances.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <EmptyState
                      icon="💵"
                      title="No Advance Records"
                      description="No advance requests are pending finance processing."
                    />
                  </td>
                </tr>
              ) : (
                financeAdvances.map((adv) => (
                  <tr key={adv.id}>
                    <td><strong>{adv.advanceNumber}</strong></td>
                    <td>{adv.employee?.firstName} {adv.employee?.lastName}</td>
                    <td><NeuBadge variant="info">{adv.type?.name}</NeuBadge></td>
                    <td>{formatINR(adv.requestedAmount)}</td>
                    <td>{formatINR(adv.disbursedAmount || 0)}</td>
                    <td><strong>{formatINR(adv.outstandingAmount || 0)}</strong></td>
                    <td>{getStatusBadge(adv.status)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {adv.status === 'PENDING_FINANCE' && (
                          <NeuButton
                            size="sm"
                            variant="primary"
                            onClick={() => handleFinanceApprove(adv.id, adv.requestedAmount, adv.installmentCount)}
                          >
                            Approve
                          </NeuButton>
                        )}
                        {adv.status === 'APPROVED' && (
                          <NeuButton size="sm" variant="secondary" onClick={() => handleOpenDisburse(adv)}>
                            Disburse Funds
                          </NeuButton>
                        )}
                        {['DISBURSED', 'PARTIALLY_REPAID'].includes(adv.status) && (
                          <NeuButton size="sm" variant="ghost" onClick={() => handleOpenRepay(adv)}>
                            Record Repay
                          </NeuButton>
                        )}
                        <NeuButton size="sm" variant="ghost" onClick={() => openScheduleDetail(adv.id)}>
                          View Schedules
                        </NeuButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Types & Policy / Limits */}
      {activeTab === 'types' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.5rem' }}>
          <div className="advances-page__table-wrapper">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ margin: 0 }}>Available Advance Types ({advanceTypes.length})</h4>
              {isHrOrAdmin && (
                <NeuButton size="sm" variant="primary" onClick={handleOpenAddType} icon="+">
                  Add Advance Type
                </NeuButton>
              )}
            </div>
            <table className="advances-page__table">
              <thead>
                <tr>
                  <th>Type Name</th>
                  <th>Max Limit</th>
                  <th>Max Installments</th>
                  <th>Status</th>
                  {isHrOrAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {advanceTypes.length === 0 ? (
                  <tr>
                    <td colSpan={isHrOrAdmin ? 5 : 4} style={{ textAlign: 'center', padding: '2rem' }}>
                      <EmptyState
                        icon="💳"
                        title="No Advance Types Configured"
                        description="No salary advance types have been configured for this organization yet."
                      />
                    </td>
                  </tr>
                ) : (
                  advanceTypes.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div><strong>{t.name}</strong></div>
                        <small style={{ color: '#64748b' }}>{t.code}</small>
                        {t.description && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>{t.description}</div>}
                      </td>
                      <td>{t.maxAmount ? formatINR(t.maxAmount) : `${t.maxSalaryMultiple || 1}x Monthly Salary`}</td>
                      <td>{t.maxInstallments || 6} months</td>
                      <td><NeuBadge variant={t.isActive ? 'success' : 'neutral'}>{t.isActive ? 'Active' : 'Disabled'}</NeuBadge></td>
                      {isHrOrAdmin && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <NeuButton size="sm" variant="ghost" onClick={() => handleOpenEditType(t)}>
                              Edit
                            </NeuButton>
                            <NeuButton
                              size="sm"
                              variant={t.isActive ? 'secondary' : 'primary'}
                              onClick={() => handleToggleTypeStatus(t)}
                            >
                              {t.isActive ? 'Deactivate' : 'Activate'}
                            </NeuButton>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <NeuCard style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h4 style={{ margin: 0 }}>Advance & Repayment Policy</h4>
              {isHrOrAdmin && (
                <NeuButton size="sm" variant="ghost" onClick={handleOpenEditPolicy}>
                  Edit Policy
                </NeuButton>
              )}
            </div>
            {policy ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.875rem' }}>
                <div><strong>Max Advance Amount:</strong> {policy.maxAdvanceAmount ? formatINR(policy.maxAdvanceAmount) : 'Based on type'}</div>
                <div><strong>Max Installments Allowed:</strong> {policy.maxInstallmentsAllowed || 12} months</div>
                <div><strong>Min Months of Service Required:</strong> {policy.minMonthsOfService || 3} months</div>
                <div><strong>Allow Concurrent Advances:</strong> {policy.allowConcurrentAdvances ? 'Yes' : 'No (1 active at a time)'}</div>
                <div><strong>Automated Payroll Deduction:</strong> {policy.autoDeductFromPayroll ? 'Yes (via ADV_DED line)' : 'No'}</div>
              </div>
            ) : (
              <p style={{ color: '#64748b' }}>Standard organization advance policy active.</p>
            )}
          </NeuCard>
        </div>
      )}

      {/* Tab 5: Reports */}
      {activeTab === 'reports' && isHrOrAdmin && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <NeuButton variant="secondary" onClick={downloadCSV} icon="📥">
              Export Advances CSV
            </NeuButton>
          </div>

          <div className="advances-page__table-wrapper">
            <h4 style={{ margin: '0 0 1rem 0' }}>Advances Ledger by Department</h4>
            <table className="advances-page__table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Total Disbursed</th>
                  <th>Total Outstanding</th>
                  <th>Active Advances</th>
                </tr>
              </thead>
              <tbody>
                {reportData?.byDepartment?.map((d) => (
                  <tr key={d.department}>
                    <td><strong>{d.department}</strong></td>
                    <td>{formatINR(d.disbursed)}</td>
                    <td><strong style={{ color: d.outstanding > 0 ? '#b91c1c' : '#15803d' }}>{formatINR(d.outstanding)}</strong></td>
                    <td>{d.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Request Advance */}
      <NeuModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        title="Request Employee Advance"
        subtitle="Apply for a salary or emergency cash advance"
      >
        <form onSubmit={handleRequestAdvance} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="advances-page__form-group">
            <label>Advance Type *</label>
            <NeuSelect
              value={requestForm.typeId}
              onChange={(e) => setRequestForm({ ...requestForm, typeId: e.target.value })}
              options={[
                { value: '', label: `-- Select Advance Type (${advanceTypes.length} available) --` },
                ...advanceTypes
                  .filter((t) => t.isActive !== false)
                  .map((t) => ({
                    value: t.id,
                    label: `${t.name} (Max ${t.maxInstallments || 6} mos) ${t.maxAmount ? `- Limit: ₹${Number(t.maxAmount).toLocaleString('en-IN')}` : ''}`,
                  })),
              ]}
              required
            >
              <option value="">-- Select Advance Type ({advanceTypes.length} available) --</option>
              {advanceTypes.filter((t) => t.isActive !== false).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (Max {t.maxInstallments || 6} mos) {t.maxAmount ? `- Limit: ₹${Number(t.maxAmount).toLocaleString('en-IN')}` : ''}
                </option>
              ))}
            </NeuSelect>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Requested Amount (₹) *</label>
              <NeuInput
                type="number"
                step="100"
                placeholder="10000"
                value={requestForm.requestedAmount}
                onChange={(e) => setRequestForm({ ...requestForm, requestedAmount: e.target.value })}
                required
              />
            </div>

            <div className="advances-page__form-group">
              <label>Repayment Installments (Months) *</label>
              <NeuSelect
                value={String(requestForm.installmentCount)}
                onChange={(e) => setRequestForm({ ...requestForm, installmentCount: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} month{n > 1 ? 's' : ''} {requestForm.requestedAmount ? `(₹${Math.round(Number(requestForm.requestedAmount) / n)}/mo)` : ''}
                  </option>
                ))}
              </NeuSelect>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Repayment Method</label>
              <NeuSelect
                value={requestForm.repaymentMethod}
                onChange={(e) => setRequestForm({ ...requestForm, repaymentMethod: e.target.value })}
              >
                <option value="SALARY_DEDUCTION">Salary Deduction (Automated on Payslip)</option>
                <option value="DIRECT_PAYMENT">Direct Bank Settlement</option>
              </NeuSelect>
            </div>

            <div className="advances-page__form-group">
              <label>Repayment Start Date *</label>
              <NeuInput
                type="date"
                value={requestForm.repaymentStartDate}
                onChange={(e) => setRequestForm({ ...requestForm, repaymentStartDate: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="advances-page__form-group">
            <label>Reason & Purpose *</label>
            <textarea
              className="advances-page__textarea"
              placeholder="State the reason for requesting this advance..."
              value={requestForm.reason}
              onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsRequestModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              Submit Request
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: View Installment Schedules */}
      <NeuModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        title={`Repayment Schedule: ${selectedAdvance?.advanceNumber || ''}`}
        subtitle={`Total: ${formatINR(selectedAdvance?.disbursedAmount || selectedAdvance?.requestedAmount)} • Outstanding: ${formatINR(selectedAdvance?.outstandingAmount || 0)}`}
      >
        {selectedAdvance && (
          <div>
            <div className="advances-page__schedules-list">
              {selectedAdvance.schedules?.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#64748b' }}>No repayment schedule generated yet (pending disbursement).</p>
              ) : (
                selectedAdvance.schedules?.map((s) => (
                  <div key={s.id} className="advances-page__schedule-row">
                    <div>
                      <strong>Installment #{s.installmentNumber}</strong>
                      <div style={{ color: '#64748b' }}>Due: {new Date(s.dueDate).toLocaleDateString()}</div>
                    </div>
                    <div>
                      <strong>{formatINR(s.scheduledAmount)}</strong>
                    </div>
                    <div>
                      <NeuBadge variant={s.status === 'DEDUCTED' || s.status === 'PAID' ? 'success' : 'warning'}>
                        {s.status}
                      </NeuBadge>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <NeuButton variant="primary" onClick={() => setIsScheduleModalOpen(false)}>
                Close
              </NeuButton>
            </div>
          </div>
        )}
      </NeuModal>

      {/* Modal: Disburse Advance */}
      <NeuModal
        isOpen={isDisburseModalOpen}
        onClose={() => setIsDisburseModalOpen(false)}
        title="Disburse Advance & Generate Schedules"
        subtitle="Confirm disbursement amount and auto-generate installment schedules"
      >
        <form onSubmit={handleConfirmDisburse} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Disbursed Amount (₹) *</label>
              <NeuInput
                type="number"
                value={disburseForm.disbursedAmount}
                onChange={(e) => setDisburseForm({ ...disburseForm, disbursedAmount: e.target.value })}
                required
              />
            </div>

            <div className="advances-page__form-group">
              <label>Installment Count (Months) *</label>
              <NeuInput
                type="number"
                min="1"
                max="12"
                value={disburseForm.installmentCount}
                onChange={(e) => setDisburseForm({ ...disburseForm, installmentCount: Number(e.target.value) })}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Repayment Start Date *</label>
              <NeuInput
                type="date"
                value={disburseForm.repaymentStartDate}
                onChange={(e) => setDisburseForm({ ...disburseForm, repaymentStartDate: e.target.value })}
                required
              />
            </div>

            <div className="advances-page__form-group">
              <label>Disbursement Reference / Transaction ID *</label>
              <NeuInput
                placeholder="e.g. NEFT-DISB-774411"
                value={disburseForm.disbursementReference}
                onChange={(e) => setDisburseForm({ ...disburseForm, disbursementReference: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="advances-page__schedule-preview">
            <small style={{ fontWeight: 600, color: '#475569' }}>
              Schedule Preview: {disburseForm.installmentCount} monthly installments of ₹{Math.round(Number(disburseForm.disbursedAmount || 0) / Number(disburseForm.installmentCount || 1))} starting on {disburseForm.repaymentStartDate || 'selected date'}.
            </small>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsDisburseModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary">
              Confirm Disbursement
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Record Repayment */}
      <NeuModal
        isOpen={isRepayModalOpen}
        onClose={() => setIsRepayModalOpen(false)}
        title="Record Early Repayment / Settlement"
        subtitle="Record cash or direct bank payment against outstanding advance"
      >
        <form onSubmit={handleConfirmRepay} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="advances-page__form-group">
            <label>Repayment Amount (₹) *</label>
            <NeuInput
              type="number"
              step="0.01"
              value={repayForm.amount}
              onChange={(e) => setRepayForm({ ...repayForm, amount: e.target.value })}
              required
            />
          </div>

          <div className="advances-page__form-group">
            <label>Payment Notes / Reference</label>
            <NeuInput
              value={repayForm.notes}
              onChange={(e) => setRepayForm({ ...repayForm, notes: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsRepayModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary">
              Record Payment
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Add / Edit Advance Type */}
      <NeuModal
        isOpen={isTypeModalOpen}
        onClose={() => setIsTypeModalOpen(false)}
        title={editingType ? `Edit Advance Type: ${editingType.name}` : 'Add Advance Type'}
        subtitle="Configure loan classification, credit ceilings, and repayment tenors"
      >
        <form onSubmit={handleSaveType} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="advances-page__form-group">
            <label>Type Name *</label>
            <NeuInput
              placeholder="e.g. Festival Advance, Medical Emergency, Equipment Loan"
              value={typeForm.name}
              onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Type Code (Optional)</label>
              <NeuInput
                placeholder="Auto-generated if blank (e.g. FESTIVAL)"
                value={typeForm.code}
                onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })}
                disabled={Boolean(editingType)}
              />
            </div>

            <div className="advances-page__form-group">
              <label>Max Amount Ceiling (₹)</label>
              <NeuInput
                type="number"
                placeholder="Leave empty for multiple-based"
                value={typeForm.maxAmount}
                onChange={(e) => setTypeForm({ ...typeForm, maxAmount: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Max Salary Multiple (e.g. 1 = 1x Salary)</label>
              <NeuInput
                type="number"
                step="0.5"
                placeholder="1"
                value={typeForm.maxSalaryMultiple}
                onChange={(e) => setTypeForm({ ...typeForm, maxSalaryMultiple: e.target.value })}
              />
            </div>

            <div className="advances-page__form-group">
              <label>Maximum Installments (Months)</label>
              <NeuInput
                type="number"
                min="1"
                max="24"
                placeholder="6"
                value={typeForm.maxInstallments}
                onChange={(e) => setTypeForm({ ...typeForm, maxInstallments: e.target.value })}
              />
            </div>
          </div>

          <div className="advances-page__form-group">
            <label>Description & Purpose</label>
            <textarea
              className="advances-page__textarea"
              placeholder="Describe eligibility conditions and purpose for this advance type..."
              value={typeForm.description}
              onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
            />
          </div>

          <div style={{ paddingTop: '0.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={typeForm.isActive}
                onChange={(e) => setTypeForm({ ...typeForm, isActive: e.target.checked })}
              />
              Advance Type Active (Available for employee requests)
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsTypeModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              {editingType ? 'Update Type' : 'Create Type'}
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Edit Advance Policy */}
      <NeuModal
        isOpen={isPolicyModalOpen}
        onClose={() => setIsPolicyModalOpen(false)}
        title="Organizational Advance Policy"
        subtitle="Configure advance limits, tenure caps, and automated payroll recovery"
      >
        <form onSubmit={handleSavePolicy} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="advances-page__form-group">
              <label>Maximum Advance Cap (₹)</label>
              <NeuInput
                type="number"
                placeholder="Leave blank for type limits"
                value={policyForm.maxAdvanceAmount}
                onChange={(e) => setPolicyForm({ ...policyForm, maxAdvanceAmount: e.target.value })}
              />
            </div>

            <div className="advances-page__form-group">
              <label>Max Installments Allowed (Months)</label>
              <NeuInput
                type="number"
                min="1"
                max="24"
                value={policyForm.maxInstallmentsAllowed}
                onChange={(e) => setPolicyForm({ ...policyForm, maxInstallmentsAllowed: e.target.value })}
              />
            </div>
          </div>

          <div className="advances-page__form-group">
            <label>Minimum Months of Service Before Eligible</label>
            <NeuInput
              type="number"
              min="0"
              max="24"
              value={policyForm.minMonthsOfService}
              onChange={(e) => setPolicyForm({ ...policyForm, minMonthsOfService: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.5rem 0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={policyForm.autoDeductFromPayroll}
                onChange={(e) => setPolicyForm({ ...policyForm, autoDeductFromPayroll: e.target.checked })}
              />
              Automatically deduct scheduled installments from monthly payroll payslips (ADV_DED)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={policyForm.allowConcurrentAdvances}
                onChange={(e) => setPolicyForm({ ...policyForm, allowConcurrentAdvances: e.target.checked })}
              />
              Allow employees to have multiple concurrent active advances
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsPolicyModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              Save Advance Policy
            </NeuButton>
          </div>
        </form>
      </NeuModal>
    </div>
  );
}
