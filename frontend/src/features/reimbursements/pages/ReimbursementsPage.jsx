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
import './ReimbursementsPage.scss';

function formatINR(val) {
  if (val === null || val === undefined || isNaN(val)) return '₹0';
  return `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export default function ReimbursementsPage() {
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
  const [myClaims, setMyClaims] = useState([]);
  const [teamClaims, setTeamClaims] = useState([]);
  const [financeClaims, setFinanceClaims] = useState([]);
  const [categories, setCategories] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [summary, setSummary] = useState({ totalClaimed: 0, totalPending: 0, totalApproved: 0, totalPaid: 0 });
  const [reportData, setReportData] = useState(null);

  // Filter
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [submitForm, setSubmitForm] = useState({
    categoryId: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    description: '',
    project: '',
    client: '',
    receiptName: '',
    receiptUrl: '',
  });

  const [selectedClaim, setSelectedClaim] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Reject Modal
  const [rejectClaimId, setRejectClaimId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

  // Mark Paid Modal
  const [payClaimId, setPayClaimId] = useState(null);
  const [payForm, setPayForm] = useState({
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    paymentNotes: '',
  });
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);

  // Submitting state
  const [submitting, setSubmitting] = useState(false);

  // Category Add / Edit Modal
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    code: '',
    description: '',
    maxLimit: '',
    receiptRequired: true,
    receiptMinAmount: '0',
    isActive: true,
  });

  // Policy Edit Modal
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    maxAmountPerClaim: '',
    monthlyLimitPerEmployee: '',
    isStrictLimit: true,
    requireManagerApproval: true,
    requireFinanceApproval: true,
  });

  const tabs = useMemo(() => {
    const list = [{ id: 'my', label: 'My Expense Claims', badge: myClaims.length }];
    list.push({ id: 'team', label: 'Team Approvals', badge: teamClaims.length });
    if (isFinance) {
      list.push({ id: 'finance', label: 'Finance Review & Payout', badge: financeClaims.length });
    }
    list.push({
      id: 'categories',
      label: isHrOrAdmin ? 'Categories & Policy' : 'Categories & Limits',
      badge: categories.length > 0 ? categories.length : undefined,
    });
    if (isHrOrAdmin) {
      list.push({ id: 'reports', label: 'Expense Reports' });
    }
    return list;
  }, [myClaims.length, teamClaims.length, financeClaims.length, isFinance, isHrOrAdmin, categories.length]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [myRes, teamRes, finRes, catRes, polRes, repRes] = await Promise.all([
        api.get('/reimbursements', { params: { view: 'my', status: statusFilter } }).catch(() => ({ data: { data: { claims: [], summary: {} } } })),
        api.get('/reimbursements', { params: { view: 'team', status: 'PENDING_MANAGER' } }).catch(() => ({ data: { data: { claims: [] } } })),
        isFinance ? api.get('/reimbursements', { params: { view: 'all', status: 'PENDING_FINANCE' } }).catch(() => ({ data: { data: { claims: [] } } })) : Promise.resolve({ data: { data: { claims: [] } } }),
        api.get('/reimbursements/categories').catch(() => ({ data: { data: [] } })),
        api.get('/reimbursements/policy').catch(() => ({ data: { data: {} } })),
        isHrOrAdmin ? api.get('/reimbursements/reports').catch(() => ({ data: { data: null } })) : Promise.resolve({ data: { data: null } }),
      ]);

      setMyClaims(myRes.data?.data?.claims || []);
      setSummary(myRes.data?.data?.summary || { totalClaimed: 0, totalPending: 0, totalApproved: 0, totalPaid: 0 });
      setTeamClaims(teamRes.data?.data?.claims || []);
      setFinanceClaims(finRes.data?.data?.claims || []);

      const rawCategories = catRes.data?.data;
      const loadedCategories = Array.isArray(rawCategories)
        ? rawCategories
        : (rawCategories?.categories || catRes.data?.categories || []);
      setCategories(loadedCategories);

      const rawPolicy = polRes.data?.data;
      const loadedPolicy =
        rawPolicy?.policy ||
        (rawPolicy && typeof rawPolicy === 'object' && !Array.isArray(rawPolicy) ? rawPolicy : polRes.data?.policy || null);
      setPolicy(loadedPolicy);
      setReportData(repRes.data?.data || null);

      if (loadedCategories.length && !submitForm.categoryId) {
        setSubmitForm((prev) => ({ ...prev, categoryId: loadedCategories[0].id }));
      }
    } catch (err) {
      toast.show('Failed to load reimbursement data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isFinance, isHrOrAdmin, toast, submitForm.categoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmitClaim(e) {
    e.preventDefault();
    if (!submitForm.categoryId || !submitForm.amount || !submitForm.description.trim()) {
      toast.show('Please complete all required fields.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/reimbursements', {
        ...submitForm,
        amount: Number(submitForm.amount),
        receiptName: submitForm.receiptName || (submitForm.receiptUrl ? 'receipt_doc.pdf' : null),
      });
      toast.show('Reimbursement claim submitted successfully!', 'success');
      setIsSubmitModalOpen(false);
      setSubmitForm({
        categoryId: categories[0]?.id || '',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        description: '',
        project: '',
        client: '',
        receiptName: '',
        receiptUrl: '',
      });
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to submit claim.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManagerApprove(claimId) {
    try {
      await api.post(`/reimbursements/${claimId}/manager-action`, {
        action: 'APPROVE',
        notes: 'Approved by manager.',
      });
      toast.show('Claim approved successfully!', 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to approve claim.', 'error');
    }
  }

  function handleOpenRejectModal(claimId) {
    setRejectClaimId(claimId);
    setRejectionReason('');
    setIsRejectModalOpen(true);
  }

  async function handleConfirmReject() {
    if (!rejectionReason.trim()) {
      toast.show('Please enter a rejection reason.', 'error');
      return;
    }
    try {
      await api.post(`/reimbursements/${rejectClaimId}/manager-action`, {
        action: 'REJECT',
        reason: rejectionReason.trim(),
      });
      toast.show('Claim rejected.', 'info');
      setIsRejectModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to reject claim.', 'error');
    }
  }

  async function handleFinanceApprove(claimId) {
    try {
      await api.post(`/reimbursements/${claimId}/finance-action`, {
        action: 'APPROVE',
        notes: 'Verified and approved by finance.',
      });
      toast.show('Claim verified and approved by finance!', 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to approve claim.', 'error');
    }
  }

  function handleOpenPayModal(claimId) {
    setPayClaimId(claimId);
    setPayForm({
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: `TXN-${Date.now().toString().slice(-6)}`,
      paymentNotes: 'Settled via corporate account',
    });
    setIsPayModalOpen(true);
  }

  async function handleConfirmPayment(e) {
    e.preventDefault();
    if (!payForm.paymentReference.trim()) {
      toast.show('Payment reference is required.', 'error');
      return;
    }
    try {
      await api.post(`/reimbursements/${payClaimId}/finance-action`, {
        action: 'MARK_PAID',
        paymentMethod: payForm.paymentMethod,
        paymentReference: payForm.paymentReference.trim(),
        paymentNotes: payForm.paymentNotes.trim(),
      });
      toast.show('Reimbursement marked as PAID!', 'success');
      setIsPayModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to record payment.', 'error');
    }
  }

  function handleOpenAddCategory() {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      code: '',
      description: '',
      maxLimit: '',
      receiptRequired: true,
      receiptMinAmount: '0',
      isActive: true,
    });
    setIsCategoryModalOpen(true);
  }

  function handleOpenEditCategory(cat) {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name || '',
      code: cat.code || '',
      description: cat.description || '',
      maxLimit: cat.maxLimit ? String(cat.maxLimit) : (cat.maxAmount ? String(cat.maxAmount) : ''),
      receiptRequired: Boolean(cat.receiptRequired),
      receiptMinAmount: cat.receiptMinAmount !== undefined ? String(cat.receiptMinAmount) : '0',
      isActive: Boolean(cat.isActive),
    });
    setIsCategoryModalOpen(true);
  }

  async function handleSaveCategory(e) {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      toast.show('Category name is required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: categoryForm.name.trim(),
        code: categoryForm.code.trim() || undefined,
        description: categoryForm.description.trim() || null,
        maxLimit: categoryForm.maxLimit ? Number(categoryForm.maxLimit) : null,
        receiptRequired: Boolean(categoryForm.receiptRequired),
        receiptMinAmount: categoryForm.receiptMinAmount ? Number(categoryForm.receiptMinAmount) : 0,
        isActive: Boolean(categoryForm.isActive),
      };

      if (editingCategory) {
        await api.put(`/reimbursements/categories/${editingCategory.id}`, payload);
        toast.show(`Category "${categoryForm.name}" updated successfully!`, 'success');
      } else {
        await api.post('/reimbursements/categories', payload);
        toast.show(`Category "${categoryForm.name}" created successfully!`, 'success');
      }
      setIsCategoryModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to save category.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleCategoryStatus(cat) {
    try {
      await api.put(`/reimbursements/categories/${cat.id}`, {
        isActive: !cat.isActive,
      });
      toast.show(`Category "${cat.name}" ${cat.isActive ? 'deactivated' : 'activated'} successfully!`, 'success');
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to toggle category status.', 'error');
    }
  }

  function handleOpenEditPolicy() {
    if (!policy) return;
    setPolicyForm({
      maxAmountPerClaim: policy.maxAmountPerClaim ? String(policy.maxAmountPerClaim) : '',
      monthlyLimitPerEmployee: policy.monthlyLimitPerEmployee ? String(policy.monthlyLimitPerEmployee) : '',
      isStrictLimit: Boolean(policy.isStrictLimit),
      requireManagerApproval: Boolean(policy.requireManagerApproval),
      requireFinanceApproval: Boolean(policy.requireFinanceApproval),
    });
    setIsPolicyModalOpen(true);
  }

  async function handleSavePolicy(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        maxAmountPerClaim: policyForm.maxAmountPerClaim ? Number(policyForm.maxAmountPerClaim) : null,
        monthlyLimitPerEmployee: policyForm.monthlyLimitPerEmployee ? Number(policyForm.monthlyLimitPerEmployee) : null,
        isStrictLimit: Boolean(policyForm.isStrictLimit),
        requireManagerApproval: Boolean(policyForm.requireManagerApproval),
        requireFinanceApproval: Boolean(policyForm.requireFinanceApproval),
      };

      await api.put('/reimbursements/policy', payload);
      toast.show('Reimbursement policy updated successfully!', 'success');
      setIsPolicyModalOpen(false);
      loadData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to update policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function openClaimDetail(claimId) {
    try {
      const res = await api.get(`/reimbursements/${claimId}`);
      setSelectedClaim(res.data.data);
      setIsDetailModalOpen(true);
    } catch (err) {
      toast.show('Failed to fetch claim details.', 'error');
    }
  }

  function getStatusBadge(status) {
    switch (status) {
      case 'DRAFT':
        return <NeuBadge variant="info">Draft</NeuBadge>;
      case 'SUBMITTED':
      case 'PENDING_MANAGER':
        return <NeuBadge variant="warning">Pending Manager</NeuBadge>;
      case 'PENDING_FINANCE':
        return <NeuBadge variant="warning">Pending Finance</NeuBadge>;
      case 'APPROVED':
        return <NeuBadge variant="primary">Approved</NeuBadge>;
      case 'PAID':
        return <NeuBadge variant="success">Paid</NeuBadge>;
      case 'REJECTED':
        return <NeuBadge variant="danger">Rejected</NeuBadge>;
      case 'CANCELLED':
        return <NeuBadge variant="neutral">Cancelled</NeuBadge>;
      default:
        return <NeuBadge>{status}</NeuBadge>;
    }
  }

  function downloadCSV() {
    if (!reportData?.byCategory) return;
    const rows = [
      ['Expense Category', 'Total Amount', 'Claim Count'],
      ...reportData.byCategory.map((c) => [c.name, c.amount, c.count]),
      [],
      ['Department', 'Total Amount', 'Claim Count'],
      ...reportData.byDepartment.map((d) => [d.department, d.amount, d.count]),
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Reimbursement_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="reimbursements-page">
      {/* Header */}
      <div className="reimbursements-page__header">
        <div>
          <h1 className="reimbursements-page__title">Employee Reimbursements</h1>
          <p className="reimbursements-page__subtitle">
            Submit expense claims, attach receipts, manage approvals, and disburse payouts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <NeuButton
            variant="primary"
            size="md"
            onClick={() => setIsSubmitModalOpen(true)}
            icon="+"
          >
            Submit Expense Claim
          </NeuButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="reimbursements-page__kpis">
        <div className="reimbursements-page__kpi-card">
          <div className="reimbursements-page__kpi-icon reimbursements-page__kpi-icon--claimed">
            📑
          </div>
          <div className="reimbursements-page__kpi-body">
            <span className="reimbursements-page__kpi-value">{formatINR(summary.totalClaimed)}</span>
            <span className="reimbursements-page__kpi-label">Total Claimed</span>
          </div>
        </div>

        <div className="reimbursements-page__kpi-card">
          <div className="reimbursements-page__kpi-icon reimbursements-page__kpi-icon--pending">
            ⏳
          </div>
          <div className="reimbursements-page__kpi-body">
            <span className="reimbursements-page__kpi-value">{formatINR(summary.totalPending)}</span>
            <span className="reimbursements-page__kpi-label">Pending Approval</span>
          </div>
        </div>

        <div className="reimbursements-page__kpi-card">
          <div className="reimbursements-page__kpi-icon reimbursements-page__kpi-icon--approved">
            ✅
          </div>
          <div className="reimbursements-page__kpi-body">
            <span className="reimbursements-page__kpi-value">{formatINR(summary.totalApproved)}</span>
            <span className="reimbursements-page__kpi-label">Approved for Payout</span>
          </div>
        </div>

        <div className="reimbursements-page__kpi-card">
          <div className="reimbursements-page__kpi-icon reimbursements-page__kpi-icon--paid">
            💵
          </div>
          <div className="reimbursements-page__kpi-body">
            <span className="reimbursements-page__kpi-value">{formatINR(summary.totalPaid)}</span>
            <span className="reimbursements-page__kpi-label">Disbursed / Paid</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <NeuTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} style={{ marginBottom: '1.5rem' }} />

      {/* Tab 1: My Claims */}
      {activeTab === 'my' && (
        <>
          <div className="reimbursements-page__controls">
            <div className="reimbursements-page__filters">
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#64748b' }}>Filter Status:</span>
              {['ALL', 'PENDING_MANAGER', 'PENDING_FINANCE', 'APPROVED', 'PAID', 'REJECTED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`reimbursements-page__filter-pill ${statusFilter === st ? 'reimbursements-page__filter-pill--active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="reimbursements-page__table-wrapper">
            <table className="reimbursements-page__table">
              <thead>
                <tr>
                  <th>Claim Number</th>
                  <th>Expense Date</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Receipt</th>
                  <th>Description</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '2rem' }}>
                      <Skeleton height="35px" width="100%" />
                    </td>
                  </tr>
                ) : myClaims.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                      <EmptyState
                        icon="🧾"
                        title="No Expense Claims Found"
                        description="You haven't submitted any expense claims matching this filter."
                      />
                    </td>
                  </tr>
                ) : (
                  myClaims.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.claimNumber}</strong></td>
                      <td>{new Date(c.expenseDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      <td><NeuBadge variant="info">{c.category?.name}</NeuBadge></td>
                      <td><strong>{formatINR(c.amount)}</strong></td>
                      <td>{getStatusBadge(c.status)}</td>
                      <td>
                        {c.receiptUrl || c.receiptName ? (
                          <span
                            className="reimbursements-page__receipt-badge"
                            onClick={() => window.open(c.receiptUrl || '#', '_blank')}
                          >
                            📎 {c.receiptName || 'Receipt'}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>No receipt</span>
                        )}
                      </td>
                      <td style={{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.description}
                      </td>
                      <td>
                        <NeuButton size="sm" variant="ghost" onClick={() => openClaimDetail(c.id)}>
                          Details
                        </NeuButton>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Tab 2: Team Approvals (Managers & HR) */}
      {activeTab === 'team' && (
        <div className="reimbursements-page__table-wrapper">
          <table className="reimbursements-page__table">
            <thead>
              <tr>
                <th>Claim Number</th>
                <th>Employee</th>
                <th>Department</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Receipt</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teamClaims.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <EmptyState
                      icon="🎉"
                      title="All Clear!"
                      description="No pending expense claims from your team members require review."
                    />
                  </td>
                </tr>
              ) : (
                teamClaims.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.claimNumber}</strong></td>
                    <td>
                      <div><strong>{c.employee?.firstName} {c.employee?.lastName}</strong></div>
                      <small style={{ color: '#64748b' }}>{c.employee?.employeeCode}</small>
                    </td>
                    <td>{c.employee?.department?.name || '—'}</td>
                    <td><NeuBadge variant="info">{c.category?.name}</NeuBadge></td>
                    <td><strong>{formatINR(c.amount)}</strong></td>
                    <td>
                      {c.receiptUrl || c.receiptName ? (
                        <span
                          className="reimbursements-page__receipt-badge"
                          onClick={() => window.open(c.receiptUrl || '#', '_blank')}
                        >
                          📎 {c.receiptName || 'Receipt'}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>None</span>
                      )}
                    </td>
                    <td style={{ maxWidth: '200px' }}>{c.description}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <NeuButton size="sm" variant="primary" onClick={() => handleManagerApprove(c.id)}>
                          Approve
                        </NeuButton>
                        <NeuButton size="sm" variant="danger" onClick={() => handleOpenRejectModal(c.id)}>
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

      {/* Tab 3: Finance Review & Payout */}
      {activeTab === 'finance' && isFinance && (
        <div className="reimbursements-page__table-wrapper">
          <table className="reimbursements-page__table">
            <thead>
              <tr>
                <th>Claim Number</th>
                <th>Employee</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Receipt</th>
                <th>Manager Note</th>
                <th>Finance Actions</th>
              </tr>
            </thead>
            <tbody>
              {financeClaims.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <EmptyState
                      icon="💵"
                      title="No Claims Pending Finance"
                      description="No expense claims are currently awaiting financial verification or payout."
                    />
                  </td>
                </tr>
              ) : (
                financeClaims.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.claimNumber}</strong></td>
                    <td>{c.employee?.firstName} {c.employee?.lastName}</td>
                    <td><NeuBadge variant="info">{c.category?.name}</NeuBadge></td>
                    <td><strong>{formatINR(c.amount)}</strong></td>
                    <td>{getStatusBadge(c.status)}</td>
                    <td>
                      {c.receiptUrl || c.receiptName ? (
                        <span
                          className="reimbursements-page__receipt-badge"
                          onClick={() => window.open(c.receiptUrl || '#', '_blank')}
                        >
                          📎 {c.receiptName || 'Receipt'}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>None</span>
                      )}
                    </td>
                    <td><small>{c.managerNotes || '—'}</small></td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {c.status === 'PENDING_FINANCE' && (
                          <NeuButton size="sm" variant="primary" onClick={() => handleFinanceApprove(c.id)}>
                            Verify & Approve
                          </NeuButton>
                        )}
                        <NeuButton size="sm" variant="secondary" onClick={() => handleOpenPayModal(c.id)}>
                          Mark as Paid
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

      {/* Tab 4: Categories & Policy / Limits */}
      {activeTab === 'categories' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.5rem' }}>
          <div className="reimbursements-page__table-wrapper">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ margin: 0 }}>Expense Categories ({categories.length})</h4>
              {isHrOrAdmin && (
                <NeuButton size="sm" variant="primary" onClick={handleOpenAddCategory} icon="+">
                  Add Category
                </NeuButton>
              )}
            </div>
            <table className="reimbursements-page__table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Max Limit</th>
                  <th>Receipt Policy</th>
                  <th>Status</th>
                  {isHrOrAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={isHrOrAdmin ? 5 : 4} style={{ textAlign: 'center', padding: '2rem' }}>
                      <EmptyState
                        icon="📂"
                        title="No Categories Configured"
                        description="No expense categories have been set up for this organization yet."
                      />
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <tr key={cat.id}>
                      <td>
                        <div><strong>{cat.name}</strong></div>
                        <small style={{ color: '#64748b' }}>{cat.code}</small>
                        {cat.description && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>{cat.description}</div>}
                      </td>
                      <td>{cat.maxLimit ? formatINR(cat.maxLimit) : (cat.maxAmount ? formatINR(cat.maxAmount) : 'No cap')}</td>
                      <td>
                        {cat.receiptRequired
                          ? 'Mandatory (All claims)'
                          : (Number(cat.receiptMinAmount) > 0 ? `Required > ${formatINR(cat.receiptMinAmount)}` : 'Optional')}
                      </td>
                      <td>
                        <NeuBadge variant={cat.isActive ? 'success' : 'neutral'}>
                          {cat.isActive ? 'Active' : 'Disabled'}
                        </NeuBadge>
                      </td>
                      {isHrOrAdmin && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <NeuButton size="sm" variant="ghost" onClick={() => handleOpenEditCategory(cat)}>
                              Edit
                            </NeuButton>
                            <NeuButton
                              size="sm"
                              variant={cat.isActive ? 'secondary' : 'primary'}
                              onClick={() => handleToggleCategoryStatus(cat)}
                            >
                              {cat.isActive ? 'Deactivate' : 'Activate'}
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
              <h4 style={{ margin: 0 }}>Organizational Reimbursement Policy</h4>
              {isHrOrAdmin && (
                <NeuButton size="sm" variant="ghost" onClick={handleOpenEditPolicy}>
                  Edit Policy
                </NeuButton>
              )}
            </div>
            {policy ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.875rem' }}>
                <div><strong>Max Amount Per Claim:</strong> {policy.maxAmountPerClaim ? formatINR(policy.maxAmountPerClaim) : 'Unlimited'}</div>
                <div><strong>Monthly Limit Per Employee:</strong> {policy.monthlyLimitPerEmployee ? formatINR(policy.monthlyLimitPerEmployee) : 'Unlimited'}</div>
                <div><strong>Enforcement Mode:</strong> {policy.isStrictLimit ? 'Strict (Blocks submission above limit)' : 'Warning only'}</div>
                <div><strong>Requires Manager Approval:</strong> {policy.requireManagerApproval ? 'Yes' : 'No'}</div>
                <div><strong>Requires Finance Verification:</strong> {policy.requireFinanceApproval ? 'Yes' : 'No'}</div>
              </div>
            ) : (
              <p style={{ color: '#64748b' }}>Default standard organization policy active.</p>
            )}
          </NeuCard>
        </div>
      )}

      {/* Tab 5: Reports */}
      {activeTab === 'reports' && isHrOrAdmin && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <NeuButton variant="secondary" onClick={downloadCSV} icon="📥">
              Export CSV Report
            </NeuButton>
          </div>

          <div className="reimbursements-page__reports-grid">
            <div className="reimbursements-page__chart-card">
              <h4 className="reimbursements-page__chart-title">Expenses by Category</h4>
              <div className="reimbursements-page__bar-list">
                {reportData?.byCategory?.map((item) => {
                  const total = reportData.totalAmount || 1;
                  const pct = Math.min(100, Math.round((item.amount / total) * 100));
                  return (
                    <div key={item.id} className="reimbursements-page__bar-row">
                      <div className="reimbursements-page__bar-meta">
                        <span>{item.name} ({item.count} claims)</span>
                        <strong>{formatINR(item.amount)} ({pct}%)</strong>
                      </div>
                      <div className="reimbursements-page__bar-track">
                        <div className="reimbursements-page__bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="reimbursements-page__chart-card">
              <h4 className="reimbursements-page__chart-title">Expenses by Department</h4>
              <div className="reimbursements-page__bar-list">
                {reportData?.byDepartment?.map((dept) => {
                  const total = reportData.totalAmount || 1;
                  const pct = Math.min(100, Math.round((dept.amount / total) * 100));
                  return (
                    <div key={dept.department} className="reimbursements-page__bar-row">
                      <div className="reimbursements-page__bar-meta">
                        <span>{dept.department} ({dept.count} claims)</span>
                        <strong>{formatINR(dept.amount)} ({pct}%)</strong>
                      </div>
                      <div className="reimbursements-page__bar-track">
                        <div className="reimbursements-page__bar-fill" style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #10b981, #059669)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Submit Claim */}
      <NeuModal
        isOpen={isSubmitModalOpen}
        onClose={() => setIsSubmitModalOpen(false)}
        title="Submit Reimbursement Claim"
        subtitle="Fill in expense details and attach receipt"
      >
        <form onSubmit={handleSubmitClaim} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="reimbursements-page__form-group">
            <label>Expense Category *</label>
            <NeuSelect
              value={submitForm.categoryId}
              onChange={(e) => setSubmitForm({ ...submitForm, categoryId: e.target.value })}
              options={[
                { value: '', label: `-- Select Expense Category (${categories.length} available) --` },
                ...categories
                  .filter((c) => c.isActive !== false)
                  .map((c) => ({
                    value: c.id,
                    label: `${c.name} ${c.maxLimit ? `(Max: ₹${Number(c.maxLimit).toLocaleString('en-IN')})` : ''}`,
                  })),
              ]}
              required
            >
              <option value="">-- Select Expense Category ({categories.length} available) --</option>
              {categories.filter((c) => c.isActive !== false).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.maxLimit ? `(Max: ₹${Number(c.maxLimit).toLocaleString('en-IN')})` : ''}
                </option>
              ))}
            </NeuSelect>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="reimbursements-page__form-group">
              <label>Amount (₹) *</label>
              <NeuInput
                type="number"
                step="0.01"
                placeholder="0.00"
                value={submitForm.amount}
                onChange={(e) => setSubmitForm({ ...submitForm, amount: e.target.value })}
                required
              />
            </div>

            <div className="reimbursements-page__form-group">
              <label>Expense Date *</label>
              <NeuInput
                type="date"
                value={submitForm.expenseDate}
                onChange={(e) => setSubmitForm({ ...submitForm, expenseDate: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="reimbursements-page__form-group">
            <label>Description & Purpose *</label>
            <textarea
              className="reimbursements-page__textarea"
              placeholder="Describe the nature of the expense and business purpose..."
              value={submitForm.description}
              onChange={(e) => setSubmitForm({ ...submitForm, description: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="reimbursements-page__form-group">
              <label>Project Name (Optional)</label>
              <NeuInput
                placeholder="e.g. Mobile App v2"
                value={submitForm.project}
                onChange={(e) => setSubmitForm({ ...submitForm, project: e.target.value })}
              />
            </div>

            <div className="reimbursements-page__form-group">
              <label>Client Name (Optional)</label>
              <NeuInput
                placeholder="e.g. Acme Corp"
                value={submitForm.client}
                onChange={(e) => setSubmitForm({ ...submitForm, client: e.target.value })}
              />
            </div>
          </div>

          <div className="reimbursements-page__form-group">
            <label>Receipt Attachment (Document / Image URL or File)</label>
            <NeuInput
              placeholder="Enter receipt file path or document URL"
              value={submitForm.receiptUrl}
              onChange={(e) =>
                setSubmitForm({
                  ...submitForm,
                  receiptUrl: e.target.value,
                  receiptName: e.target.value ? e.target.value.split('/').pop() : '',
                })
              }
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsSubmitModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              Submit Claim
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Claim Detail & Audit Trail */}
      <NeuModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={`Claim: ${selectedClaim?.claimNumber || ''}`}
        subtitle="Full claim details, approvals, and audit trail"
      >
        {selectedClaim && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div><strong>Category:</strong> {selectedClaim.category?.name}</div>
              <div><strong>Amount:</strong> {formatINR(selectedClaim.amount)}</div>
              <div><strong>Expense Date:</strong> {new Date(selectedClaim.expenseDate).toLocaleDateString()}</div>
              <div><strong>Status:</strong> {getStatusBadge(selectedClaim.status)}</div>
              <div><strong>Employee:</strong> {selectedClaim.employee?.firstName} {selectedClaim.employee?.lastName}</div>
              <div><strong>Department:</strong> {selectedClaim.employee?.department?.name || '—'}</div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <strong>Description:</strong>
              <p style={{ margin: '0.25rem 0', color: '#475569' }}>{selectedClaim.description}</p>
            </div>

            {selectedClaim.paymentReference && (
              <div style={{ padding: '0.75rem', background: '#dcfce7', borderRadius: '8px', marginBottom: '1rem' }}>
                <strong>Settlement Details:</strong>
                <div>Reference ID: {selectedClaim.paymentReference}</div>
                <div>Payment Method: {selectedClaim.paymentMethod}</div>
              </div>
            )}

            <h4>Audit Trail & Lifecycle</h4>
            <div className="reimbursements-page__audit-timeline">
              {selectedClaim.audits?.map((a) => (
                <div key={a.id} className="reimbursements-page__audit-item">
                  <div className="reimbursements-page__audit-header">
                    <span className="reimbursements-page__audit-title">{a.action.replace(/_/g, ' ')}</span>
                    <span className="reimbursements-page__audit-time">
                      {new Date(a.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="reimbursements-page__audit-notes">{a.notes}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <NeuButton variant="primary" onClick={() => setIsDetailModalOpen(false)}>
                Close
              </NeuButton>
            </div>
          </div>
        )}
      </NeuModal>

      {/* Modal: Reject Claim */}
      <NeuModal
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        title="Reject Reimbursement Claim"
        subtitle="Provide a mandatory reason for declining this expense"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="reimbursements-page__form-group">
            <label>Rejection Reason *</label>
            <textarea
              className="reimbursements-page__textarea"
              placeholder="State why this expense claim is being rejected..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsRejectModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton variant="danger" onClick={handleConfirmReject}>
              Confirm Rejection
            </NeuButton>
          </div>
        </div>
      </NeuModal>

      {/* Modal: Mark Paid */}
      <NeuModal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        title="Disburse / Mark as Paid"
        subtitle="Record settlement reference and payment method"
      >
        <form onSubmit={handleConfirmPayment} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="reimbursements-page__form-group">
            <label>Payment Method *</label>
            <NeuSelect
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
            >
              <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
              <option value="PAYROLL">Include in Next Payroll Payrun</option>
              <option value="CASH">Cash Voucher</option>
              <option value="CHEQUE">Corporate Cheque</option>
            </NeuSelect>
          </div>

          <div className="reimbursements-page__form-group">
            <label>Transaction / UTR Reference ID *</label>
            <NeuInput
              placeholder="e.g. NEFT-20261122-8899"
              value={payForm.paymentReference}
              onChange={(e) => setPayForm({ ...payForm, paymentReference: e.target.value })}
              required
            />
          </div>

          <div className="reimbursements-page__form-group">
            <label>Disbursement Notes</label>
            <NeuInput
              placeholder="e.g. Processed via HDFC primary business account"
              value={payForm.paymentNotes}
              onChange={(e) => setPayForm({ ...payForm, paymentNotes: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsPayModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary">
              Confirm Settlement
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Add / Edit Expense Category */}
      <NeuModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        title={editingCategory ? `Edit Category: ${editingCategory.name}` : 'Add Expense Category'}
        subtitle="Configure expense classification, policy caps, and receipt requirements"
      >
        <form onSubmit={handleSaveCategory} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="reimbursements-page__form-group">
            <label>Category Name *</label>
            <NeuInput
              placeholder="e.g. Client Entertainment, Home Office, Relocation"
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="reimbursements-page__form-group">
              <label>Category Code (Optional)</label>
              <NeuInput
                placeholder="Auto-generated if empty (e.g. ENTERTAINMENT)"
                value={categoryForm.code}
                onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value })}
                disabled={Boolean(editingCategory)}
              />
            </div>

            <div className="reimbursements-page__form-group">
              <label>Maximum Claim Limit (₹)</label>
              <NeuInput
                type="number"
                placeholder="Leave empty for unlimited"
                value={categoryForm.maxLimit}
                onChange={(e) => setCategoryForm({ ...categoryForm, maxLimit: e.target.value })}
              />
            </div>
          </div>

          <div className="reimbursements-page__form-group">
            <label>Description & Scope</label>
            <textarea
              className="reimbursements-page__textarea"
              placeholder="Describe what expenses are covered under this category..."
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', alignItems: 'center' }}>
            <div className="reimbursements-page__form-group">
              <label>Receipt Mandatory Threshold (₹)</label>
              <NeuInput
                type="number"
                placeholder="0 = all amounts"
                value={categoryForm.receiptMinAmount}
                onChange={(e) => setCategoryForm({ ...categoryForm, receiptMinAmount: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingTop: '1.25rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={categoryForm.receiptRequired}
                  onChange={(e) => setCategoryForm({ ...categoryForm, receiptRequired: e.target.checked })}
                />
                Receipt mandatory for all claims
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={categoryForm.isActive}
                  onChange={(e) => setCategoryForm({ ...categoryForm, isActive: e.target.checked })}
                />
                Category Active (Available to employees)
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsCategoryModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              {editingCategory ? 'Update Category' : 'Create Category'}
            </NeuButton>
          </div>
        </form>
      </NeuModal>

      {/* Modal: Edit Reimbursement Policy */}
      <NeuModal
        isOpen={isPolicyModalOpen}
        onClose={() => setIsPolicyModalOpen(false)}
        title="Organizational Reimbursement Policy"
        subtitle="Set organizational expense rules, limits, and approval routing"
      >
        <form onSubmit={handleSavePolicy} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="reimbursements-page__form-group">
              <label>Max Amount Per Claim (₹)</label>
              <NeuInput
                type="number"
                placeholder="e.g. 50000"
                value={policyForm.maxAmountPerClaim}
                onChange={(e) => setPolicyForm({ ...policyForm, maxAmountPerClaim: e.target.value })}
              />
            </div>

            <div className="reimbursements-page__form-group">
              <label>Monthly Limit Per Employee (₹)</label>
              <NeuInput
                type="number"
                placeholder="e.g. 100000"
                value={policyForm.monthlyLimitPerEmployee}
                onChange={(e) => setPolicyForm({ ...policyForm, monthlyLimitPerEmployee: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.5rem 0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={policyForm.isStrictLimit}
                onChange={(e) => setPolicyForm({ ...policyForm, isStrictLimit: e.target.checked })}
              />
              Strict limit enforcement (Blocks submission if limit is exceeded)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={policyForm.requireManagerApproval}
                onChange={(e) => setPolicyForm({ ...policyForm, requireManagerApproval: e.target.checked })}
              />
              Require Reporting Manager review before Finance verification
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={policyForm.requireFinanceApproval}
                onChange={(e) => setPolicyForm({ ...policyForm, requireFinanceApproval: e.target.checked })}
              />
              Require Finance verification prior to payout disbursement
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsPolicyModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary" loading={submitting}>
              Save Policy
            </NeuButton>
          </div>
        </form>
      </NeuModal>
    </div>
  );
}
