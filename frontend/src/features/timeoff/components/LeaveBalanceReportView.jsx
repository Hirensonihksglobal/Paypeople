import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Search,
  Filter,
  Download,
  FileSpreadsheet,
  PlusCircle,
  Clock,
  User,
  Building2,
  BookOpen,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  History,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useSelector } from 'react-redux';
import './LeaveBalanceReportView.scss';

export default function LeaveBalanceReportView() {
  const toast = useToast();
  const user = useSelector((s) => s.auth.user);
  const isHrOrAdmin = ['ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'SYSTEM_ADMIN'].includes(user?.role);

  const currentYear = new Date().getFullYear();
  const [periodStart, setPeriodStart] = useState(`${currentYear}-01-01`);
  const [periodEnd, setPeriodEnd] = useState(`${currentYear}-12-31`);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [departments, setDepartments] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Drilldown Ledger Modal State
  const [ledgerEmployee, setLedgerEmployee] = useState(null);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('');

  // Adjustment Modal State
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustEmployeeId, setAdjustEmployeeId] = useState('');
  const [adjustTypeId, setAdjustTypeId] = useState('');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [adjustType, setAdjustType] = useState('MANUAL_CREDIT');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  // Load dropdown lists
  useEffect(() => {
    Promise.all([
      api.get('/employees/departments').catch(() => ({ data: [] })),
      api.get('/time-off/types').catch(() => ({ data: [] })),
    ]).then(([deptRes, typesRes]) => {
      setDepartments(deptRes?.data?.data || deptRes?.data || []);
      setLeaveTypes(typesRes?.data?.data || typesRes?.data || []);
    });
  }, []);

  // Fetch Leave Balance Report Data
  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (periodStart) params.set('period_start', periodStart);
      if (periodEnd) params.set('period_end', periodEnd);
      if (selectedDept) params.set('department_id', selectedDept);
      if (selectedType) params.set('type_id', selectedType);

      const res = await api.get(`/time-off/reports/balance-report?${params.toString()}`);
      setReportData(res?.data?.data || res?.data || null);
    } catch (err) {
      toast.show(err.message || 'Failed to load leave balance report', 'error');
    } finally {
      setLoading(false);
    }
  }, [periodStart, periodEnd, selectedDept, selectedType, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Open Employee Leave Ledger Drilldown
  const handleOpenLedger = async (employee, typeId = '') => {
    setLedgerEmployee(employee);
    setLedgerTypeFilter(typeId);
    setLedgerLoading(true);
    try {
      const url = typeId
        ? `/time-off/ledger/${employee.id}?type_id=${typeId}`
        : `/time-off/ledger/${employee.id}`;
      const res = await api.get(url);
      setLedgerEntries(res?.data?.data?.entries || res?.data?.entries || []);
    } catch (err) {
      toast.show(err.message || 'Failed to load employee ledger', 'error');
    } finally {
      setLedgerLoading(false);
    }
  };

  const handleLedgerTypeChange = async (typeId) => {
    if (!ledgerEmployee) return;
    setLedgerTypeFilter(typeId);
    setLedgerLoading(true);
    try {
      const url = typeId
        ? `/time-off/ledger/${ledgerEmployee.id}?type_id=${typeId}`
        : `/time-off/ledger/${ledgerEmployee.id}`;
      const res = await api.get(url);
      setLedgerEntries(res?.data?.data?.entries || res?.data?.entries || []);
    } catch (err) {
      toast.show(err.message || 'Failed to filter ledger', 'error');
    } finally {
      setLedgerLoading(false);
    }
  };

  // Submit Manual Adjustment
  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustEmployeeId || !adjustTypeId || !adjustAmount) {
      toast.show('Please fill all required adjustment fields', 'warning');
      return;
    }
    setAdjustSubmitting(true);
    try {
      await api.post('/time-off/ledger/adjust', {
        employee_id: adjustEmployeeId,
        type_id: adjustTypeId,
        amount: parseFloat(adjustAmount),
        transaction_type: adjustType,
        notes: adjustNotes || 'Manual balance adjustment',
      });
      toast.show('Leave balance adjusted successfully', 'success');
      setIsAdjustModalOpen(false);
      setAdjustAmount('');
      setAdjustNotes('');
      fetchReport();
    } catch (err) {
      toast.show(err.message || 'Failed to adjust leave balance', 'error');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  // Export to CSV
  const exportToCSV = () => {
    if (!reportData || !reportData.rows) {
      toast.show('No data to export', 'warning');
      return;
    }

    let csv = `"PAYPEOPLE — LEAVE BALANCE REPORT"\n`;
    csv += `"Period:","${periodStart} to ${periodEnd}"\n\n`;

    const headers = [
      'Emp Code',
      'Employee Name',
      'Department',
      'Designation',
      'Leave Type',
      'Opening Balance',
      'Added in Period',
      'Utilized',
      'Closing Balance',
      'Unpaid Leave Taken',
    ];
    csv += headers.join(',') + '\n';

    for (const r of reportData.rows) {
      const row = [
        `"${r.employee.employeeCode}"`,
        `"${r.employee.fullName}"`,
        `"${r.employee.departmentName}"`,
        `"${r.employee.jobTitle}"`,
        `"${r.type.name} (${r.type.code})"`,
        r.openingBalance,
        r.addedDuringPeriod,
        r.utilized,
        r.closingBalance,
        r.unpaidLeaveUtilized,
      ];
      csv += row.join(',') + '\n';
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Paypeople_Leave_Balance_Report_${periodStart}_to_${periodEnd}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.show('Report exported successfully', 'success');
  };

  const rows = reportData?.rows || [];
  const summary = reportData?.summary || {};

  // Filter rows by search query
  const filteredRows = rows.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.employee.fullName.toLowerCase().includes(q) ||
      r.employee.employeeCode.toLowerCase().includes(q) ||
      r.type.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="leave-balance-report-view">
      {/* ── 1. Summary Metric Cards ── */}
      <div className="lbr-metric-grid">
        <div className="lbr-metric-card">
          <span className="lbr-metric-card__title">Total Opening Balance</span>
          <div className="lbr-metric-card__value">{summary.totalOpening || 0} <span className="lbr-unit">Days</span></div>
          <span className="lbr-metric-card__desc">Allocated at start of period</span>
        </div>

        <div className="lbr-metric-card">
          <span className="lbr-metric-card__title">Added in Period</span>
          <div className="lbr-metric-card__value lbr-metric-card__value--green">
            +{summary.totalAdded || 0} <span className="lbr-unit">Days</span>
          </div>
          <span className="lbr-metric-card__desc">Accruals & manual credits</span>
        </div>

        <div className="lbr-metric-card">
          <span className="lbr-metric-card__title">Utilized Leave</span>
          <div className="lbr-metric-card__value lbr-metric-card__value--amber">
            {summary.totalUtilized || 0} <span className="lbr-unit">Days</span>
          </div>
          <span className="lbr-metric-card__desc">Approved leave taken</span>
        </div>

        <div className="lbr-metric-card">
          <span className="lbr-metric-card__title">Total Closing Balance</span>
          <div className="lbr-metric-card__value lbr-metric-card__value--blue">
            {summary.totalClosing || 0} <span className="lbr-unit">Days</span>
          </div>
          <span className="lbr-metric-card__desc">Available remaining days</span>
        </div>

        <div className="lbr-metric-card">
          <span className="lbr-metric-card__title">Unpaid Leave (LWP)</span>
          <div className="lbr-metric-card__value lbr-metric-card__value--rose">
            {summary.totalUnpaidLeave || 0} <span className="lbr-unit">Days</span>
          </div>
          <span className="lbr-metric-card__desc">Loss of pay days</span>
        </div>
      </div>

      {/* ── 2. Filters & Action Card ── */}
      <div className="lbr-control-card">
        <div className="lbr-control-card__header">
          <div className="lbr-filters">
            <div className="lbr-filter-item">
              <span className="lbr-filter-label">Period Start:</span>
              <input
                type="date"
                className="lbr-input"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
              />
            </div>

            <div className="lbr-filter-item">
              <span className="lbr-filter-label">Period End:</span>
              <input
                type="date"
                className="lbr-input"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
              />
            </div>

            <div className="lbr-filter-item">
              <select
                className="lbr-select"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lbr-filter-item">
              <select
                className="lbr-select"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
              >
                <option value="">All Leave Types</option>
                {leaveTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="lbr-actions">
            {isHrOrAdmin && (
              <button
                type="button"
                className="lbr-btn lbr-btn--primary"
                onClick={() => setIsAdjustModalOpen(true)}
              >
                <PlusCircle size={15} />
                <span>Adjust Balance</span>
              </button>
            )}

            <button
              type="button"
              className="lbr-btn lbr-btn--secondary"
              onClick={exportToCSV}
            >
              <FileSpreadsheet size={15} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="lbr-search-bar">
          <Search size={15} className="lbr-search-icon" />
          <input
            type="text"
            placeholder="Search by employee name, ID or leave type..."
            className="lbr-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="lbr-clear-btn"
              onClick={() => setSearchQuery('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ── 3. Table Card ── */}
      <div className="lbr-table-card">
        {loading ? (
          <div style={{ padding: '24px' }}>
            <Skeleton count={8} height={40} />
          </div>
        ) : filteredRows.length === 0 ? (
          <EmptyState
            title="No Leave Balances Found"
            description="No balance records match the selected date filters and criteria."
          />
        ) : (
          <div className="lbr-table-wrapper">
            <table className="lbr-table">
              <thead>
                <tr>
                  <th>Employee Code</th>
                  <th>Employee Name</th>
                  <th>Department</th>
                  <th>Leave Type</th>
                  <th style={{ textAlign: 'right' }}>Opening</th>
                  <th style={{ textAlign: 'right' }}>Added (+Accrual)</th>
                  <th style={{ textAlign: 'right' }}>Utilized</th>
                  <th style={{ textAlign: 'right' }}>Closing Balance</th>
                  <th style={{ textAlign: 'right' }}>Unpaid Taken</th>
                  <th style={{ textAlign: 'center' }}>Ledger History</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr key={`${row.employee.id}_${row.type.id}_${idx}`} className="lbr-tr">
                    <td className="lbr-td--code">{row.employee.employeeCode}</td>
                    <td className="lbr-td--emp">
                      <div className="lbr-emp-cell">
                        <span className="lbr-emp-name">{row.employee.fullName}</span>
                        <span className="lbr-emp-job">{row.employee.jobTitle}</span>
                      </div>
                    </td>
                    <td>{row.employee.departmentName}</td>
                    <td>
                      <span
                        className="lbr-type-badge"
                        style={{
                          backgroundColor: `${row.type.color}20`,
                          color: row.type.color,
                          borderColor: `${row.type.color}40`,
                        }}
                      >
                        {row.type.name} ({row.type.code})
                      </span>
                    </td>
                    <td className="lbr-td--num">{row.openingBalance}</td>
                    <td className="lbr-td--num lbr-td--added">
                      {row.addedDuringPeriod > 0 ? `+${row.addedDuringPeriod}` : '0'}
                    </td>
                    <td className="lbr-td--num lbr-td--utilized">{row.utilized}</td>
                    <td className="lbr-td--num lbr-td--closing">
                      <button
                        type="button"
                        className="lbr-closing-btn"
                        onClick={() => handleOpenLedger(row.employee, row.type.id)}
                        title="Click to view chronological leave ledger"
                      >
                        {row.closingBalance} Days
                      </button>
                    </td>
                    <td className="lbr-td--num lbr-td--unpaid">
                      {row.unpaidLeaveUtilized > 0 ? `${row.unpaidLeaveUtilized}` : '—'}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="lbr-ledger-link-btn"
                        onClick={() => handleOpenLedger(row.employee, row.type.id)}
                      >
                        <History size={14} />
                        <span>Ledger</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. Employee Leave Ledger Modal (Drilldown) ── */}
      {ledgerEmployee && (
        <div className="lbr-modal-overlay" onClick={() => setLedgerEmployee(null)}>
          <div className="lbr-ledger-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lbr-ledger-modal__header">
              <div className="lbr-ledger-modal__title-group">
                <h3>Employee Leave Ledger</h3>
                <span className="lbr-ledger-modal__subtitle">
                  {ledgerEmployee.fullName} ({ledgerEmployee.employeeCode}) • {ledgerEmployee.departmentName}
                </span>
              </div>
              <button
                type="button"
                className="lbr-icon-btn"
                onClick={() => setLedgerEmployee(null)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter by Leave Type */}
            <div className="lbr-ledger-modal__filter-bar">
              <span className="lbr-filter-label">Filter Leave Type:</span>
              <select
                className="lbr-select"
                value={ledgerTypeFilter}
                onChange={(e) => handleLedgerTypeChange(e.target.value)}
              >
                <option value="">All Leave Types</option>
                {leaveTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Ledger Transactions Table */}
            <div className="lbr-ledger-modal__body">
              {ledgerLoading ? (
                <Skeleton count={6} height={36} />
              ) : ledgerEntries.length === 0 ? (
                <EmptyState
                  title="No Ledger Transactions"
                  description="No balance movements or leave transactions recorded for this employee yet."
                />
              ) : (
                <div className="lbr-ledger-table-wrapper">
                  <table className="lbr-ledger-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Transaction Type</th>
                        <th>Leave Type</th>
                        <th style={{ textAlign: 'right' }}>Amount</th>
                        <th style={{ textAlign: 'right' }}>Balance After</th>
                        <th>Reference ID</th>
                        <th>Notes / Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledgerEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="lbr-ledger-date">{entry.transactionDate}</td>
                          <td>
                            <span className={`lbr-tx-badge lbr-tx-badge--${entry.transactionType.toLowerCase()}`}>
                              {entry.transactionType.replace('_', ' ')}
                            </span>
                          </td>
                          <td>
                            <span className="lbr-type-tag">{entry.type?.code || 'LEAVE'}</span>
                          </td>
                          <td
                            className={`lbr-ledger-amt ${
                              entry.amount > 0 ? 'lbr-ledger-amt--pos' : 'lbr-ledger-amt--neg'
                            }`}
                          >
                            {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                          </td>
                          <td className="lbr-ledger-bal">{entry.balanceAfter}</td>
                          <td className="lbr-ledger-ref">{entry.referenceId || '—'}</td>
                          <td className="lbr-ledger-notes">{entry.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lbr-ledger-modal__footer">
              <button
                type="button"
                className="lbr-btn lbr-btn--secondary"
                onClick={() => setLedgerEmployee(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. Manual Balance Adjustment Modal ── */}
      {isAdjustModalOpen && (
        <div className="lbr-modal-overlay" onClick={() => setIsAdjustModalOpen(false)}>
          <div className="lbr-adjust-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lbr-adjust-modal__header">
              <h3>Adjust Employee Leave Balance</h3>
              <button
                type="button"
                className="lbr-icon-btn"
                onClick={() => setIsAdjustModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="lbr-adjust-form">
              <div className="lbr-form-group">
                <label>Select Employee *</label>
                <select
                  className="lbr-select"
                  value={adjustEmployeeId}
                  onChange={(e) => setAdjustEmployeeId(e.target.value)}
                  required
                >
                  <option value="">Select an employee...</option>
                  {reportData?.rows?.map((r) => (
                    <option key={r.employee.id} value={r.employee.id}>
                      {r.employee.fullName} ({r.employee.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lbr-form-group">
                <label>Select Leave Type *</label>
                <select
                  className="lbr-select"
                  value={adjustTypeId}
                  onChange={(e) => setAdjustTypeId(e.target.value)}
                  required
                >
                  <option value="">Select leave type...</option>
                  {leaveTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lbr-form-row">
                <div className="lbr-form-group">
                  <label>Adjustment Type *</label>
                  <select
                    className="lbr-select"
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value)}
                  >
                    <option value="MANUAL_CREDIT">Manual Credit (+)</option>
                    <option value="ADJUSTMENT">Administrative Adjustment</option>
                    <option value="EXPIRY">Balance Expiry (-)</option>
                  </select>
                </div>

                <div className="lbr-form-group">
                  <label>Days (Amount) *</label>
                  <input
                    type="number"
                    step="0.5"
                    className="lbr-input"
                    placeholder="e.g. 2.5 or -1.0"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="lbr-form-group">
                <label>Audit Reason / Notes *</label>
                <textarea
                  className="lbr-textarea"
                  rows={3}
                  placeholder="Provide detailed explanation for this balance adjustment (required for audit trail)..."
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  required
                />
              </div>

              <div className="lbr-adjust-modal__footer">
                <button
                  type="button"
                  className="lbr-btn lbr-btn--secondary"
                  onClick={() => setIsAdjustModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lbr-btn lbr-btn--primary"
                  disabled={adjustSubmitting}
                >
                  {adjustSubmitting ? 'Adjusting...' : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
