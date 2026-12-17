import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar,
  Search,
  Filter,
  Download,
  Printer,
  ChevronDown,
  Info,
  Clock,
  User,
  Building2,
  Briefcase,
  CheckCircle2,
  X,
  FileSpreadsheet,
  AlertCircle,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { WorkLocationBadge, WORK_LOCATION_OPTIONS } from './WorkLocationModal.jsx';
import './AttendanceMatrixView.scss';

const PRESETS = [
  { label: 'This Month', key: 'this-month' },
  { label: 'Last Month', key: 'last-month' },
  { label: 'This Week', key: 'this-week' },
  { label: 'Last Week', key: 'last-week' },
  { label: 'August 2026', key: 'aug-2026' },
  { label: 'September 2026', key: 'sep-2026' },
  { label: 'Custom', key: 'custom' },
];

function getPresetRange(key) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (key === 'this-month') {
    const start = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
    return { start, end };
  }
  if (key === 'last-month') {
    const start = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return { start, end };
  }
  if (key === 'this-week') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const mon = new Date(now.setDate(diff));
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return {
      start: mon.toISOString().slice(0, 10),
      end: sun.toISOString().slice(0, 10),
    };
  }
  if (key === 'last-week') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1) - 7;
    const mon = new Date(now.setDate(diff));
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return {
      start: mon.toISOString().slice(0, 10),
      end: sun.toISOString().slice(0, 10),
    };
  }
  if (key === 'aug-2026') {
    return { start: '2026-08-01', end: '2026-08-31' };
  }
  if (key === 'sep-2026') {
    return { start: '2026-09-01', end: '2026-09-30' };
  }
  return { start: '', end: '' };
}

export default function AttendanceMatrixView({ onSwitchToLogs }) {
  const toast = useToast();

  // Date filters
  const [activePreset, setActivePreset] = useState('this-month');
  const [startDate, setStartDate] = useState(() => getPresetRange('this-month').start);
  const [endDate, setEndDate] = useState(() => getPresetRange('this-month').end);

  // Filter dropdowns
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedJob, setSelectedJob] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedWorkLocation, setSelectedWorkLocation] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Data
  const [matrixData, setMatrixData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCell, setSelectedCell] = useState(null);

  // Column visibility
  const [visibleSummaryCols, setVisibleSummaryCols] = useState({
    presentDays: true,
    offDays: true,
    workingDays: true,
    absentDays: true,
    paidLeaveDays: true,
    unpaidLeaveDays: true,
    halfDays: true,
    lateDays: true,
    overtimeHours: true,
    wfhDays: true,
  });
  const [showColPicker, setShowColPicker] = useState(false);

  // Load department & job lists
  useEffect(() => {
    Promise.all([
      api.get('/employees/departments').catch(() => ({ data: [] })),
      api.get('/employees/jobs').catch(() => ({ data: [] })),
    ]).then(([dRes, jRes]) => {
      setDepartments(dRes?.data?.data || dRes?.data || []);
      setDesignations(jRes?.data?.data || jRes?.data || []);
    });
  }, []);

  const handlePresetSelect = (key) => {
    setActivePreset(key);
    if (key !== 'custom') {
      const { start, end } = getPresetRange(key);
      setStartDate(start);
      setEndDate(end);
    }
  };

  // Fetch matrix data
  const fetchMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      if (selectedDept) params.set('department_id', selectedDept);
      if (selectedJob) params.set('designation_id', selectedJob);
      if (selectedStatus) params.set('status', selectedStatus);
      if (selectedWorkLocation) params.set('work_location', selectedWorkLocation);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await api.get(`/attendance/matrix?${params.toString()}`);
      setMatrixData(res?.data?.data || res?.data || null);
    } catch (err) {
      toast.show(err.message || 'Failed to load attendance matrix', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedDept, selectedJob, selectedStatus, selectedWorkLocation, searchQuery, toast]);

  useEffect(() => {
    fetchMatrix();
  }, [fetchMatrix]);

  // Export matrix to CSV / Excel
  const exportToCSV = () => {
    if (!matrixData || !matrixData.dates || !matrixData.rows) {
      toast.show('No data to export', 'warning');
      return;
    }

    const { dates, rows, totals, legend } = matrixData;

    // Header 1: Metadata
    let csv = `"PAYPEOPLE — ATTENDANCE REGISTER MATRIX"\n`;
    csv += `"Period:","${startDate} to ${endDate}"\n`;
    csv += `"Total Employees:","${rows.length}","Total Period Days:","${dates.length}"\n\n`;

    // Header 2: Column Titles
    const headerCols = [
      'Emp Code',
      'Employee Name',
      'Department',
      'Designation',
      ...dates.map((d) => `"${d.dayNum} ${d.dayOfWeekName}"`),
      'Present Days',
      'Off Days',
      'Working Days',
      'Absent Days',
      'Paid Leave',
      'Unpaid Leave',
      'Half Days',
      'Late Days',
      'Overtime (Hrs)',
      'WFH Days',
    ];
    csv += headerCols.join(',') + '\n';

    // Rows
    for (const r of rows) {
      const rowCols = [
        `"${r.employee.employeeCode}"`,
        `"${r.employee.fullName}"`,
        `"${r.employee.departmentName}"`,
        `"${r.employee.jobTitle}"`,
        ...r.cells.map((c) => `"${c.indicator}"`),
        r.summary.presentDays,
        r.summary.offDays,
        r.summary.workingDays,
        r.summary.absentDays,
        r.summary.paidLeaveDays,
        r.summary.unpaidLeaveDays,
        r.summary.halfDays,
        r.summary.lateDays,
        r.summary.overtimeHours,
        r.summary.wfhDays,
      ];
      csv += rowCols.join(',') + '\n';
    }

    // Totals Row
    const totalsCols = [
      '"TOTAL"',
      '""',
      '""',
      '""',
      ...dates.map(() => '""'),
      totals.presentDays,
      totals.offDays,
      totals.workingDays,
      totals.absentDays,
      totals.paidLeaveDays,
      totals.unpaidLeaveDays,
      totals.halfDays,
      totals.lateDays,
      totals.overtimeHours,
      totals.wfhDays,
    ];
    csv += totalsCols.join(',') + '\n\n';

    // Legend at bottom
    csv += `"ATTENDANCE LEGEND:"\n`;
    for (const leg of legend) {
      csv += `"${leg.code}","${leg.name}","${leg.description}"\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Paypeople_Attendance_Matrix_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.show('Attendance register exported successfully', 'success');
  };

  const handlePrint = () => {
    window.print();
  };

  const dates = matrixData?.dates || [];
  const rows = matrixData?.rows || [];
  const totals = matrixData?.totals || {};
  const legend = matrixData?.legend || [];

  const getIndicatorBadgeClass = (indicator) => {
    switch (indicator) {
      case 'P':
        return 'matrix-badge--present';
      case 'A':
        return 'matrix-badge--absent';
      case 'L':
        return 'matrix-badge--late';
      case 'H':
        return 'matrix-badge--half';
      case 'WO':
        return 'matrix-badge--wo';
      case 'HO':
        return 'matrix-badge--holiday';
      case 'LV':
        return 'matrix-badge--leave';
      case 'UL':
        return 'matrix-badge--unpaid';
      case 'WFH':
        return 'matrix-badge--wfh';
      case 'OT':
        return 'matrix-badge--ot';
      case 'M':
        return 'matrix-badge--missing';
      default:
        return 'matrix-badge--scheduled';
    }
  };

  return (
    <div className="attendance-matrix-view">
      {/* ── 1. Controls & Filter Bar ── */}
      <div className="matrix-control-card">
        {/* Top preset pills & actions */}
        <div className="matrix-control-card__header">
          <div className="matrix-presets">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`matrix-preset-pill ${activePreset === p.key ? 'matrix-preset-pill--active' : ''}`}
                onClick={() => handlePresetSelect(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="matrix-actions">
            <button
              type="button"
              className="matrix-btn matrix-btn--secondary"
              onClick={() => setShowColPicker(!showColPicker)}
              title="Toggle Summary Columns"
            >
              <Eye size={15} />
              <span>Columns</span>
            </button>

            <button
              type="button"
              className="matrix-btn matrix-btn--secondary"
              onClick={exportToCSV}
              title="Export to CSV / Excel"
            >
              <FileSpreadsheet size={15} />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              className="matrix-btn matrix-btn--secondary"
              onClick={handlePrint}
              title="Print Matrix Register"
            >
              <Printer size={15} />
              <span>Print</span>
            </button>

            {onSwitchToLogs && (
              <button
                type="button"
                className="matrix-btn matrix-btn--primary"
                onClick={onSwitchToLogs}
              >
                <Clock size={15} />
                <span>Daily Punch Logs</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Dropdowns & Date Pickers */}
        <div className="matrix-control-card__filters">
          <div className="matrix-filter-group">
            <span className="matrix-filter-label">From:</span>
            <input
              type="date"
              className="matrix-input matrix-input--date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setActivePreset('custom');
              }}
            />
          </div>

          <div className="matrix-filter-group">
            <span className="matrix-filter-label">To:</span>
            <input
              type="date"
              className="matrix-input matrix-input--date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setActivePreset('custom');
              }}
            />
          </div>

          <div className="matrix-filter-group">
            <select
              className="matrix-select"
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

          <div className="matrix-filter-group">
            <select
              className="matrix-select"
              value={selectedJob}
              onChange={(e) => setSelectedJob(e.target.value)}
            >
              <option value="">All Designations</option>
              {designations.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </div>

          <div className="matrix-filter-group">
            <select
              className="matrix-select"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active Employees</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>

          <div className="matrix-filter-group">
            <select
              className="matrix-select"
              value={selectedWorkLocation}
              onChange={(e) => setSelectedWorkLocation(e.target.value)}
            >
              <option value="">All Work Locations</option>
              {WORK_LOCATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="matrix-search-box">
            <Search size={15} className="matrix-search-icon" />
            <input
              type="text"
              placeholder="Search employee by name or code..."
              className="matrix-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="matrix-clear-btn"
                onClick={() => setSearchQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Column visibility drawer / popover */}
        {showColPicker && (
          <div className="matrix-col-picker">
            <div className="matrix-col-picker__header">
              <span>Show / Hide Summary Columns</span>
              <button
                type="button"
                className="matrix-icon-btn"
                onClick={() => setShowColPicker(false)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="matrix-col-picker__list">
              {[
                { key: 'presentDays', label: 'Present Days' },
                { key: 'offDays', label: 'Off Days' },
                { key: 'workingDays', label: 'Total Working Days' },
                { key: 'absentDays', label: 'Absent Days' },
                { key: 'paidLeaveDays', label: 'Paid Leave' },
                { key: 'unpaidLeaveDays', label: 'Unpaid Leave' },
                { key: 'halfDays', label: 'Half Days' },
                { key: 'lateDays', label: 'Late Days' },
                { key: 'overtimeHours', label: 'Overtime Hours' },
                { key: 'wfhDays', label: 'WFH Days' },
              ].map((c) => (
                <label key={c.key} className="matrix-col-checkbox">
                  <input
                    type="checkbox"
                    checked={visibleSummaryCols[c.key]}
                    onChange={(e) =>
                      setVisibleSummaryCols((prev) => ({
                        ...prev,
                        [c.key]: e.target.checked,
                      }))
                    }
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── 2. Legend Bar ── */}
      <div className="matrix-legend-card">
        <div className="matrix-legend-title">Legend:</div>
        <div className="matrix-legend-items">
          {legend.map((l) => (
            <div key={l.code} className="matrix-legend-item" title={l.description}>
              <span className={`matrix-badge ${getIndicatorBadgeClass(l.code)}`}>
                {l.code}
              </span>
              <span className="matrix-legend-item__label">{l.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── 3. Matrix Table ── */}
      <div className="matrix-table-card">
        {loading ? (
          <div style={{ padding: '32px' }}>
            <Skeleton count={10} height={36} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="No Attendance Data Found"
            description="No employee records or attendance punches match the selected date range and filter criteria."
          />
        ) : (
          <div className="matrix-table-wrapper">
            <table className="matrix-table">
              <thead>
                <tr>
                  {/* Fixed Columns */}
                  <th className="matrix-th matrix-th--sticky-code">EMP ID</th>
                  <th className="matrix-th matrix-th--sticky-name">Employee</th>

                  {/* Dynamic Date Columns */}
                  {dates.map((d) => (
                    <th
                      key={d.dateStr}
                      className={`matrix-th matrix-th--date ${d.isWeekend ? 'matrix-th--weekend' : ''}`}
                      title={`${d.dateStr} (${d.dayOfWeekName})`}
                    >
                      <div className="matrix-th__day-num">{d.dayNum}</div>
                      <div className="matrix-th__day-name">{d.dayOfWeekName}</div>
                    </th>
                  ))}

                  {/* Summary Columns */}
                  {visibleSummaryCols.presentDays && (
                    <th className="matrix-th matrix-th--summary" title="Total Present Days (0.5 for half day)">
                      Present
                    </th>
                  )}
                  {visibleSummaryCols.offDays && (
                    <th className="matrix-th matrix-th--summary" title="Weekly Offs & Holidays (no double counting)">
                      Off Days
                    </th>
                  )}
                  {visibleSummaryCols.workingDays && (
                    <th className="matrix-th matrix-th--summary" title="Scheduled Working Days (Period minus Off Days)">
                      Working Days
                    </th>
                  )}
                  {visibleSummaryCols.absentDays && (
                    <th className="matrix-th matrix-th--summary" title="Unexcused Absences">
                      Absent
                    </th>
                  )}
                  {visibleSummaryCols.paidLeaveDays && (
                    <th className="matrix-th matrix-th--summary" title="Approved Paid Leave">
                      Paid Leave
                    </th>
                  )}
                  {visibleSummaryCols.unpaidLeaveDays && (
                    <th className="matrix-th matrix-th--summary" title="Unpaid Leave / LWP">
                      Unpaid Leave
                    </th>
                  )}
                  {visibleSummaryCols.halfDays && (
                    <th className="matrix-th matrix-th--summary">Half Days</th>
                  )}
                  {visibleSummaryCols.lateDays && (
                    <th className="matrix-th matrix-th--summary">Late Days</th>
                  )}
                  {visibleSummaryCols.overtimeHours && (
                    <th className="matrix-th matrix-th--summary">OT (Hrs)</th>
                  )}
                  {visibleSummaryCols.wfhDays && (
                    <th className="matrix-th matrix-th--summary">WFH</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => (
                  <tr key={row.employee.id} className="matrix-tr">
                    {/* Sticky Employee Code */}
                    <td className="matrix-td matrix-td--sticky-code">
                      <span className="matrix-emp-code">{row.employee.employeeCode}</span>
                    </td>

                    {/* Sticky Employee Name */}
                    <td className="matrix-td matrix-td--sticky-name">
                      <div className="matrix-emp-info">
                        <span className="matrix-emp-name">{row.employee.fullName}</span>
                        <span className="matrix-emp-dept">
                          {row.employee.departmentName} • {row.employee.jobTitle}
                        </span>
                      </div>
                    </td>

                    {/* Date Cells */}
                    {row.cells.map((cell) => (
                      <td
                        key={cell.date}
                        className={`matrix-td matrix-td--cell ${cell.dayOfWeek === 0 || cell.dayOfWeek === 6 ? 'matrix-td--weekend' : ''}`}
                        onClick={() => setSelectedCell({ employee: row.employee, cell })}
                      >
                        <button
                          type="button"
                          className={`matrix-badge ${getIndicatorBadgeClass(cell.indicator)}`}
                          title={`${row.employee.fullName} - ${cell.date}: ${cell.label}`}
                        >
                          {cell.indicator}
                        </button>
                      </td>
                    ))}

                    {/* Row Summary Totals */}
                    {visibleSummaryCols.presentDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-present">
                        {row.summary.presentDays}
                      </td>
                    )}
                    {visibleSummaryCols.offDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-off">
                        {row.summary.offDays}
                      </td>
                    )}
                    {visibleSummaryCols.workingDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-working">
                        {row.summary.workingDays}
                      </td>
                    )}
                    {visibleSummaryCols.absentDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-absent">
                        {row.summary.absentDays}
                      </td>
                    )}
                    {visibleSummaryCols.paidLeaveDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-leave">
                        {row.summary.paidLeaveDays}
                      </td>
                    )}
                    {visibleSummaryCols.unpaidLeaveDays && (
                      <td className="matrix-td matrix-td--sum matrix-td--sum-unpaid">
                        {row.summary.unpaidLeaveDays}
                      </td>
                    )}
                    {visibleSummaryCols.halfDays && (
                      <td className="matrix-td matrix-td--sum">{row.summary.halfDays}</td>
                    )}
                    {visibleSummaryCols.lateDays && (
                      <td className="matrix-td matrix-td--sum">{row.summary.lateDays}</td>
                    )}
                    {visibleSummaryCols.overtimeHours && (
                      <td className="matrix-td matrix-td--sum">{row.summary.overtimeHours}</td>
                    )}
                    {visibleSummaryCols.wfhDays && (
                      <td className="matrix-td matrix-td--sum">{row.summary.wfhDays}</td>
                    )}
                  </tr>
                ))}
              </tbody>

              {/* Bottom Totals Row */}
              <tfoot>
                <tr className="matrix-tfoot-tr">
                  <td className="matrix-td matrix-td--sticky-code matrix-td--total-label">TOTALS</td>
                  <td className="matrix-td matrix-td--sticky-name matrix-td--total-label">
                    {rows.length} Employees
                  </td>

                  {/* Empty cells for dates in footer */}
                  {dates.map((d) => (
                    <td key={d.dateStr} className="matrix-td matrix-td--cell matrix-td--tfoot-empty">
                      —
                    </td>
                  ))}

                  {visibleSummaryCols.presentDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-present matrix-td--tfoot-val">
                      {totals.presentDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.offDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-off matrix-td--tfoot-val">
                      {totals.offDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.workingDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-working matrix-td--tfoot-val">
                      {totals.workingDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.absentDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-absent matrix-td--tfoot-val">
                      {totals.absentDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.paidLeaveDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-leave matrix-td--tfoot-val">
                      {totals.paidLeaveDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.unpaidLeaveDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--sum-unpaid matrix-td--tfoot-val">
                      {totals.unpaidLeaveDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.halfDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--tfoot-val">
                      {totals.halfDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.lateDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--tfoot-val">
                      {totals.lateDays || 0}
                    </td>
                  )}
                  {visibleSummaryCols.overtimeHours && (
                    <td className="matrix-td matrix-td--sum matrix-td--tfoot-val">
                      {totals.overtimeHours || 0}
                    </td>
                  )}
                  {visibleSummaryCols.wfhDays && (
                    <td className="matrix-td matrix-td--sum matrix-td--tfoot-val">
                      {totals.wfhDays || 0}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. Cell Details Modal ── */}
      {selectedCell && (
        <div className="matrix-modal-overlay" onClick={() => setSelectedCell(null)}>
          <div className="matrix-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="matrix-modal-card__header">
              <div className="matrix-modal-card__title-group">
                <h3>Attendance Details</h3>
                <span className="matrix-modal-card__subtitle">
                  {selectedCell.employee.fullName} ({selectedCell.employee.employeeCode})
                </span>
              </div>
              <button
                type="button"
                className="matrix-icon-btn"
                onClick={() => setSelectedCell(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="matrix-modal-card__body">
              <div className="matrix-detail-grid">
                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Date</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.date} ({selectedCell.cell.dayOfWeekName})
                  </span>
                </div>

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Status</span>
                  <div className="matrix-detail-value-status">
                    <span
                      className={`matrix-badge ${getIndicatorBadgeClass(selectedCell.cell.indicator)}`}
                    >
                      {selectedCell.cell.indicator}
                    </span>
                    <span>{selectedCell.cell.label}</span>
                  </div>
                </div>

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Check In</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.checkIn || '—'}
                  </span>
                </div>

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Check Out</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.checkOut || '—'}
                  </span>
                </div>

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Work Location</span>
                  <span className="matrix-detail-value" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {selectedCell.cell.workLocation ? (
                      <WorkLocationBadge location={selectedCell.cell.workLocation} />
                    ) : (
                      '—'
                    )}
                    {selectedCell.cell.workLocationNote && (
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {selectedCell.cell.workLocationNote}
                      </span>
                    )}
                  </span>
                </div>

                {selectedCell.cell.source && (
                  <div className="matrix-detail-item">
                    <span className="matrix-detail-label">Entry Source</span>
                    <span className="matrix-detail-value">{selectedCell.cell.source}</span>
                  </div>
                )}

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Worked Hours</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.workedHours !== null
                      ? `${selectedCell.cell.workedHours} hrs`
                      : '—'}
                  </span>
                </div>

                <div className="matrix-detail-item">
                  <span className="matrix-detail-label">Overtime Hours</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.overtimeHours > 0
                      ? `+${selectedCell.cell.overtimeHours} hrs`
                      : '0 hrs'}
                  </span>
                </div>

                {selectedCell.cell.lateMinutes > 0 && (
                  <div className="matrix-detail-item">
                    <span className="matrix-detail-label">Late Arrival</span>
                    <span className="matrix-detail-value matrix-detail-value--late">
                      {selectedCell.cell.lateMinutes} mins late
                    </span>
                  </div>
                )}

                <div className="matrix-detail-item matrix-detail-item--full">
                  <span className="matrix-detail-label">Remarks / Notes</span>
                  <span className="matrix-detail-value">
                    {selectedCell.cell.remarks || 'No notes logged for this entry'}
                  </span>
                </div>
              </div>
            </div>

            <div className="matrix-modal-card__footer">
              <button
                type="button"
                className="matrix-btn matrix-btn--primary"
                onClick={() => setSelectedCell(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
