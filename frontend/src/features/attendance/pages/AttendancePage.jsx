import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  Search,
  ChevronDown,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  X,
  AlertCircle,
  Users,
  Timer,
  User,
  BarChart3,
  Bot,
  History,
  MapPin,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import Pagination from '../../../components/ui/Pagination.jsx';
import { usePagination } from '../../../hooks/usePagination.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useModules } from '../../../hooks/useModules.js';
import { useSelector } from 'react-redux';
import AttendanceMatrixView from '../components/AttendanceMatrixView.jsx';
import WorkLocationModal, { WorkLocationBadge, WORK_LOCATION_OPTIONS } from '../components/WorkLocationModal.jsx';
import './AttendancePage.scss';

// Date formatter: '2026-09-04' -> '04 Sept 2026'
function formatDateDisplay(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return dateStr;
  }
}

// Time formatter: ISO or HH:mm -> '09:00' (IST / Asia/Kolkata)
function formatTimeDisplay(isoStr) {
  if (!isoStr) return '—';
  try {
    if (isoStr.includes('T')) {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      });
    }
    return isoStr.slice(0, 5);
  } catch {
    return '—';
  }
}

// Duration formatter: decimal hours -> '8h 15m' or '8h'
function formatWorkedDisplay(hours) {
  if (hours === null || hours === undefined || isNaN(hours)) return '—';
  const num = Number(hours);
  if (num <= 0) return '0h';
  const h = Math.floor(num);
  const m = Math.round((num - h) * 60);
  if (m === 0) return `${h}h`;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

// Overtime formatter: decimal hours -> '+2h', '+1h 15m' or '—'
function formatOvertimeDisplay(hours) {
  if (!hours || Number(hours) <= 0) return '—';
  const num = Number(hours);
  const h = Math.floor(num);
  const m = Math.round((num - h) * 60);
  if (m === 0) return `+${h}h`;
  if (h === 0) return `+${m}m`;
  return `+${h}h ${m}m`;
}

export default function AttendancePage() {
  const toast = useToast();
  const userRole = useSelector((s) => s.auth.user?.role);
  const isEmployeeRole = userRole === 'EMPLOYEE';
  const { isSubmoduleEnabled, isHrmsEnabled } = useModules();
  const isOvertimeEnabled = isSubmoduleEnabled('attendance', 'overtime');
  const isCorrectionEnabled = isSubmoduleEnabled('attendance', 'attendanceCorrections');
  const canCorrect =
    ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'MANAGER'].includes(userRole) &&
    isCorrectionEnabled;
  const canRunAutoAttendance =
    ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER'].includes(userRole) &&
    isHrmsEnabled('automaticAttendanceEnabled');

  const [pageView, setPageView] = useState(isEmployeeRole ? 'logs' : 'matrix');
  const [attendance, setAttendance] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  // Today's Check-In / Check-Out state
  const [todayRecord, setTodayRecord] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Work Location Picker state
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'checkin' | 'checkout'
  const [selectedLocation, setSelectedLocation] = useState('OFFICE');
  const [locationNote, setLocationNote] = useState('');

  // Attendance Reports state
  const [reportPeriod, setReportPeriod] = useState('daily');
  const [reportLocation, setReportLocation] = useState('ALL');
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Automatic Attendance state
  const [autoRunning, setAutoRunning] = useState(false);
  const [showAutoLogs, setShowAutoLogs] = useState(false);
  const [autoLogs, setAutoLogs] = useState([]);
  const [autoLogsLoading, setAutoLogsLoading] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [workLocationFilter, setWorkLocationFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Server-side pagination
  const pagination = usePagination(totalCount, {
    initialPageSize: 10,
    resetDeps: [debouncedSearch, statusFilter, workLocationFilter, employeeFilter, dateFilter],
  });

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [selectedRecordId, setSelectedRecordId] = useState(null);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    employeeId: '',
    attendanceDate: new Date().toISOString().slice(0, 10),
    checkInTime: '09:00',
    checkOutTime: '17:00',
    status: 'PRESENT',
    note: '',
    workLocation: 'OFFICE',
    workLocationNote: '',
    overtimeApproved: true,
  });

  // Fetch today's record for employee self-service (IST date matching backend, with 1 retry on transient 5xx)
  const fetchTodayRecord = useCallback(async () => {
    const todayISO = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const attemptFetch = () =>
      api.get('/attendance', {
        params: { start_date: todayISO, end_date: todayISO, limit: 1 },
        timeout: 25000,
      });

    try {
      let res;
      try {
        res = await attemptFetch();
      } catch (err) {
        if (!err.response || err.response.status >= 500) {
          await new Promise((r) => setTimeout(r, 600));
          res = await attemptFetch();
        } else {
          throw err;
        }
      }
      const items = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.data?.items)
        ? res.data.data.items
        : [];
      setTodayRecord(items[0] || null);
    } catch {
      // ignore after retry
    }
  }, []);

  // Fetch attendance list from backend with optional date override
  const fetchAttendance = useCallback(
    async (overrideDate) => {
      setLoading(true);
      try {
        const activeDate = overrideDate !== undefined ? overrideDate : dateFilter;
        const params = {
          page: pagination.currentPage,
          limit: pagination.pageSize,
        };
        if (activeDate) {
          params.start_date = activeDate;
          params.end_date = activeDate;
        }
        if (statusFilter !== 'ALL') params.status = statusFilter;
        if (workLocationFilter !== 'ALL') params.work_location = workLocationFilter;
        if (!isEmployeeRole && employeeFilter !== 'ALL') params.employee_id = employeeFilter;
        if (!isEmployeeRole && debouncedSearch.trim()) params.search = debouncedSearch.trim();

        const res = await api.get('/attendance', { params });
        const items = Array.isArray(res.data?.data)
          ? res.data.data
          : Array.isArray(res.data?.data?.items)
          ? res.data.data.items
          : [];
        setAttendance(items);
        const serverTotal = res.data?.pagination?.total ?? items.length;
        setTotalCount(serverTotal);
      } catch (err) {
        toast.error('Failed to load attendance records');
      } finally {
        setLoading(false);
      }
    },
    [isEmployeeRole, dateFilter, statusFilter, workLocationFilter, employeeFilter, debouncedSearch, pagination.currentPage, pagination.pageSize]
  );

  // Fetch attendance location & period report (daily / weekly / monthly)
  const fetchAttendanceReport = useCallback(async () => {
    if (isEmployeeRole) return;
    setReportLoading(true);
    try {
      const params = { period_type: reportPeriod };
      if (reportLocation !== 'ALL') params.work_location = reportLocation;
      const res = await api.get('/attendance/reports', { params });
      setReportData(res.data?.data || null);
    } catch {
      toast.error('Failed to load attendance report');
    } finally {
      setReportLoading(false);
    }
  }, [isEmployeeRole, reportPeriod, reportLocation]);

  useEffect(() => {
    if (pageView === 'reports') {
      fetchAttendanceReport();
    }
  }, [pageView, fetchAttendanceReport]);

  const handleRunAutoAttendance = async () => {
    setAutoRunning(true);
    try {
      const targetDate = dateFilter || new Date().toISOString().slice(0, 10);
      const res = await api.post('/attendance/auto-run', { date: targetDate });
      const log = res.data?.data;
      toast.success(
        `Auto-attendance (${targetDate}): ${log?.marked_count ?? 0} marked, ${log?.skipped_count ?? 0} skipped.`
      );
      await fetchAttendance();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Automatic attendance run failed');
    } finally {
      setAutoRunning(false);
    }
  };

  const handleOpenAutoLogs = async () => {
    setShowAutoLogs(true);
    setAutoLogsLoading(true);
    try {
      const res = await api.get('/attendance/auto-logs', { params: { limit: 20 } });
      setAutoLogs(res.data?.data || []);
    } catch {
      toast.error('Failed to load automation logs');
    } finally {
      setAutoLogsLoading(false);
    }
  };

  // Self check-in action
  const handleSelfCheckIn = async () => {
    setPendingAction('checkin');
    setSelectedLocation('OFFICE');
    setLocationNote('');
    setShowLocationPicker(true);
  };

  // Self check-out action
  const handleSelfCheckOut = async () => {
    setPendingAction('checkout');
    setSelectedLocation(todayRecord?.work_location || 'OFFICE');
    setLocationNote(todayRecord?.work_location_note || '');
    setShowLocationPicker(true);
  };

  // Confirm location and perform check-in/out
  const handleLocationConfirm = async () => {
    setShowLocationPicker(false);
    setActionLoading(true);
    try {
      const body = {
        work_location: selectedLocation,
        ...(locationNote.trim() ? { work_location_note: locationNote.trim() } : {}),
      };
      if (pendingAction === 'checkin') {
        await api.post('/attendance/check-in', body);
        toast.success('Successfully checked in!');
      } else {
        await api.post('/attendance/check-out', body);
        toast.success('Successfully checked out!');
      }
      await fetchTodayRecord();
      await fetchAttendance();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || (pendingAction === 'checkin' ? 'Check-in failed' : 'Check-out failed'));
    } finally {
      setActionLoading(false);
      setPendingAction(null);
    }
  };

  // Fetch employees list for dropdown (HR / Admin only)
  const fetchEmployees = useCallback(async () => {
    if (isEmployeeRole) return;
    try {
      const res = await api.get('/employees', { params: { limit: 100 } });
      const items = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.data?.items)
        ? res.data.data.items
        : [];
      setEmployees(items);
    } catch {
      // ignore
    }
  }, [isEmployeeRole]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    fetchTodayRecord();
  }, [fetchTodayRecord]);

  // Combined Employee Options (from employees API + unique attendance items)
  const employeeOptions = useMemo(() => {
    const map = new Map();

    // Add from employees API
    employees.forEach((emp) => {
      const name = `${emp.first_name || emp.firstName || ''} ${emp.last_name || emp.lastName || ''}`.trim() || 'Employee';
      const code = emp.employee_code || emp.employeeCode || emp.code || '';
      map.set(emp.id, {
        id: emp.id,
        name,
        code,
        label: code ? `${name} (${code})` : name,
      });
    });

    // Add from attendance list if missing
    attendance.forEach((att) => {
      if (att.employee_id && !map.has(att.employee_id)) {
        map.set(att.employee_id, {
          id: att.employee_id,
          name: att.employee_name || 'Employee',
          code: att.employee_code || '',
          label: att.employee_code ? `${att.employee_name} (${att.employee_code})` : (att.employee_name || 'Employee'),
        });
      }
    });

    return Array.from(map.values());
  }, [employees, attendance]);

  // Attendance records to display (already filtered & paginated by backend)
  const displayAttendance = attendance;

  // Dynamic worked hours and overtime in modal
  const computedModalHours = useMemo(() => {
    if (!formData.checkInTime || !formData.checkOutTime) {
      return { worked: '—', overtime: '—' };
    }
    const [inH, inM] = formData.checkInTime.split(':').map(Number);
    const [outH, outM] = formData.checkOutTime.split(':').map(Number);

    const startMins = inH * 60 + inM;
    const endMins = outH * 60 + outM;

    if (endMins <= startMins) {
      return { worked: '0h', overtime: '—' };
    }

    const diffMins = endMins - startMins;
    const totalHours = diffMins / 60;
    const standardDaily = 8.0;

    const workedStr = formatWorkedDisplay(totalHours);
    const otHours = totalHours > standardDaily ? totalHours - standardDaily : 0;
    const otStr = otHours > 0 ? formatOvertimeDisplay(otHours) : '—';

    return { worked: workedStr, overtime: otStr };
  }, [formData.checkInTime, formData.checkOutTime]);

  // Open Create Modal
  function handleOpenCreate() {
    setModalMode('create');
    setSelectedRecordId(null);
    setModalError('');
    const defaultEmpId = employeeOptions[0]?.id || '';
    setFormData({
      employeeId: defaultEmpId,
      attendanceDate: dateFilter || new Date().toISOString().slice(0, 10),
      checkInTime: '09:00',
      checkOutTime: '17:00',
      status: 'PRESENT',
      note: '',
      workLocation: 'OFFICE',
      workLocationNote: '',
      overtimeApproved: true,
    });
    setIsModalOpen(true);
  }

  // Open Edit / Correct Modal
  function handleOpenEdit(record) {
    setModalMode('edit');
    setSelectedRecordId(record.id);
    setModalError('');

    const inTime = formatTimeDisplay(record.check_in);
    const outTime = record.check_out ? formatTimeDisplay(record.check_out) : '';

    setFormData({
      employeeId: record.employee_id,
      attendanceDate: record.attendance_date,
      checkInTime: inTime !== '—' ? inTime : '09:00',
      checkOutTime: outTime !== '—' ? outTime : '',
      status: record.status || 'PRESENT',
      note: record.note || '',
      workLocation: record.work_location || 'OFFICE',
      workLocationNote: record.work_location_note || '',
      overtimeApproved: record.overtime_approved !== false,
    });
    setIsModalOpen(true);
  }

  // Save Modal (Create or Update)
  async function handleSubmit(e) {
    e.preventDefault();
    if (!formData.employeeId) {
      setModalError('Please select an employee.');
      return;
    }
    if (!formData.attendanceDate) {
      setModalError('Please select a date.');
      return;
    }
    if (!formData.checkInTime) {
      setModalError('Please enter a check-in time.');
      return;
    }

    setSubmitting(true);
    setModalError('');

    try {
      const dateStr = formData.attendanceDate;
      const formattedInTime = formData.checkInTime.length === 5 ? `${formData.checkInTime}:00` : formData.checkInTime;
      const checkInISO = `${dateStr}T${formattedInTime}+05:30`;
      const checkOutISO = formData.checkOutTime
        ? `${dateStr}T${formData.checkOutTime.length === 5 ? `${formData.checkOutTime}:00` : formData.checkOutTime}+05:30`
        : null;

      if (modalMode === 'create') {
        const payload = {
          employee_id: formData.employeeId,
          attendance_date: dateStr,
          check_in: checkInISO,
          check_out: checkOutISO,
          status: formData.status,
          note: formData.note || undefined,
          work_location: formData.workLocation || 'OFFICE',
          work_location_note: formData.workLocationNote || undefined,
          overtime_approved: formData.overtimeApproved,
        };

        const res = await api.post('/attendance', payload);
        if (res.data?.data) {
          toast.success('Attendance recorded successfully!');
          setDateFilter(dateStr);
          await fetchAttendance(dateStr);
          setIsModalOpen(false);
        } else {
          setModalError('Unexpected response from server.');
        }
      } else {
        // Edit / Correct mode
        const payload = {
          check_in: checkInISO,
          check_out: checkOutISO,
          status: formData.status,
          note: formData.note || undefined,
          work_location: formData.workLocation || undefined,
          work_location_note: formData.workLocationNote || undefined,
          overtime_approved: formData.overtimeApproved,
        };

        const res = await api.patch(`/attendance/${selectedRecordId}`, payload);
        if (res.data?.data) {
          toast.success('Attendance updated successfully!');
          setDateFilter(dateStr);
          await fetchAttendance(dateStr);
          setIsModalOpen(false);
        } else {
          setModalError('Unexpected response from server.');
        }
      }
    } catch (err) {
      const serverMsg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        (err.response?.status === 409
          ? 'An attendance record already exists for this employee on this date. Click the edit icon to correct it.'
          : 'Failed to save attendance. Please check input times.');
      setModalError(serverMsg);
      toast.error(serverMsg);
    } finally {
      setSubmitting(false);
    }
  }

  // Render Status Badge
  function renderStatusBadge(status) {
    const st = (status || '').toUpperCase();
    if (st === 'PRESENT') {
      return <span className="att-status-pill att-status-pill--present">Present</span>;
    }
    if (st === 'LATE') {
      return <span className="att-status-pill att-status-pill--late">Late</span>;
    }
    if (st === 'MISSING_CHECKOUT') {
      return <span className="att-status-pill att-status-pill--missing">Missing Out</span>;
    }
    if (st === 'MANUAL_EDIT') {
      return <span className="att-status-pill att-status-pill--manual">Manual Edit</span>;
    }
    return <span className="att-status-pill att-status-pill--present">{status}</span>;
  }

  return (
    <div className="attendance-page">
      {/* ── 1. Page Header ── */}
      <header className="att-header">
        <div className="att-header__left">
          <h1 className="att-header__title">Attendance</h1>
          <p className="att-header__subtitle">
            {isEmployeeRole
              ? 'Your personal daily presence, work hours, and check-in history.'
              : 'Daily presence, exceptions and corrections. Attendance feeds payroll and the dashboard.'}
          </p>
        </div>

        <div className="att-header__right">
          {/* Employee Self Check-In / Check-Out Header Controls */}
          {isEmployeeRole && (
            <div className="att-header__checkin-group">
              {!todayRecord ? (
                <button
                  className="att-header__checkin-btn att-header__checkin-btn--in"
                  onClick={handleSelfCheckIn}
                  disabled={actionLoading}
                >
                  <Clock size={16} />
                  <span>{actionLoading ? 'Checking In...' : 'Check In'}</span>
                </button>
              ) : !todayRecord.check_out ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span className="att-header__status-pill att-header__status-pill--active">
                    <Clock size={14} />
                    In: {formatTimeDisplay(todayRecord.active_session_check_in || todayRecord.check_in)}
                    {todayRecord.session_count > 1 && ` (Session ${todayRecord.session_count})`}
                    <WorkLocationBadge location={todayRecord.work_location} compact />
                  </span>
                  <button
                    className="att-header__checkin-btn att-header__checkin-btn--out"
                    onClick={handleSelfCheckOut}
                    disabled={actionLoading}
                  >
                    <Clock size={16} />
                    <span>{actionLoading ? 'Checking Out...' : 'Check Out'}</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span className="att-header__status-pill">
                    <CheckCircle2 size={15} color="#16a34a" />
                    <span>
                      Today: {formatTimeDisplay(todayRecord.check_in)} – {formatTimeDisplay(todayRecord.check_out)} ({formatWorkedDisplay(todayRecord.worked_hours)})
                      {todayRecord.session_count > 1 && ` · ${todayRecord.session_count} sessions`}
                    </span>
                    <WorkLocationBadge location={todayRecord.work_location} compact />
                  </span>
                  <button
                    className="att-header__checkin-btn att-header__checkin-btn--in"
                    onClick={handleSelfCheckIn}
                    disabled={actionLoading}
                    title="Start another check-in session for today"
                  >
                    <Clock size={15} />
                    <span>{actionLoading ? 'Checking In...' : 'Check In Again'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {canRunAutoAttendance && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                className="att-controls__clear-date"
                onClick={handleRunAutoAttendance}
                disabled={autoRunning}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                title="Generate automatic attendance for today/selected date"
              >
                <Bot size={15} />
                <span>{autoRunning ? 'Running...' : 'Run Auto Attendance'}</span>
              </button>
              <button
                type="button"
                className="att-controls__clear-date"
                onClick={handleOpenAutoLogs}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                title="View automatic attendance execution logs"
              >
                <History size={15} />
                <span>Auto Logs</span>
              </button>
            </div>
          )}

          {canCorrect && (
            <button className="att-header__add-btn" onClick={handleOpenCreate}>
              <Plus size={16} strokeWidth={2.5} />
              <span>Add / Correct</span>
            </button>
          )}
        </div>
      </header>

      {/* ── View Switcher: Matrix vs Daily Punch Logs vs Location Reports ── */}
      <div className="att-nav-tabs">
        <button
          type="button"
          className={`att-nav-tab ${pageView === 'matrix' ? 'att-nav-tab--active' : ''}`}
          onClick={() => setPageView('matrix')}
        >
          <Calendar size={16} />
          <span>Monthly Attendance Matrix</span>
        </button>
        <button
          type="button"
          className={`att-nav-tab ${pageView === 'logs' ? 'att-nav-tab--active' : ''}`}
          onClick={() => setPageView('logs')}
        >
          <Clock size={16} />
          <span>Daily Punch Logs</span>
        </button>
        {!isEmployeeRole && (
          <button
            type="button"
            className={`att-nav-tab ${pageView === 'reports' ? 'att-nav-tab--active' : ''}`}
            onClick={() => setPageView('reports')}
          >
            <BarChart3 size={16} />
            <span>Work Location Reports</span>
          </button>
        )}
      </div>

      {pageView === 'matrix' ? (
        <AttendanceMatrixView onSwitchToLogs={() => setPageView('logs')} />
      ) : pageView === 'reports' && !isEmployeeRole ? (
        <div className="att-reports-panel" style={{ display: 'grid', gap: '1.25rem' }}>
          <div className="att-controls">
            <div className="att-controls__left">
              <div className="att-controls__select-wrap">
                <select
                  value={reportPeriod}
                  onChange={(e) => setReportPeriod(e.target.value)}
                  aria-label="Report period"
                >
                  <option value="daily">Daily Report (Today)</option>
                  <option value="weekly">Weekly Report (Last 7 Days)</option>
                  <option value="monthly">Monthly Report (Current Month)</option>
                </select>
                <ChevronDown size={14} className="att-controls__select-icon" />
              </div>

              <div className="att-controls__select-wrap">
                <select
                  value={reportLocation}
                  onChange={(e) => setReportLocation(e.target.value)}
                  aria-label="Report work location filter"
                >
                  <option value="ALL">All Work Locations</option>
                  {WORK_LOCATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="att-controls__select-icon" />
              </div>
            </div>
            <div className="att-controls__right">
              {reportData && (
                <span className="att-controls__count-badge">
                  {reportData.start_date} → {reportData.end_date}
                </span>
              )}
            </div>
          </div>

          {reportLoading ? (
            <div className="att-table-card" style={{ padding: '24px' }}>
              <Skeleton variant="row" count={5} />
            </div>
          ) : !reportData ? (
            <div className="att-table-card" style={{ padding: '32px' }}>
              <EmptyState icon={BarChart3} title="No report data available" hint="Try selecting a different period or work location." />
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Total Entries</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>{reportData.totals?.records ?? 0}</div>
                </div>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#1d4ed8' }}>Work From Office</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1d4ed8', marginTop: '0.25rem' }}>{reportData.totals?.location_breakdown?.OFFICE ?? 0}</div>
                </div>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#047857' }}>Work From Home</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#047857', marginTop: '0.25rem' }}>{reportData.totals?.location_breakdown?.HOME ?? 0}</div>
                </div>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#c2410c' }}>Client Site</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#c2410c', marginTop: '0.25rem' }}>{reportData.totals?.location_breakdown?.CLIENT ?? 0}</div>
                </div>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#6d28d9' }}>Other / Remote</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#6d28d9', marginTop: '0.25rem' }}>
                    {(reportData.totals?.location_breakdown?.OTHER ?? 0) + (reportData.totals?.location_breakdown?.REMOTE ?? 0)}
                  </div>
                </div>
                <div className="att-table-card" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Worked / Overtime Hrs</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
                    {reportData.totals?.worked_hours ?? 0}h / +{reportData.totals?.overtime_hours ?? 0}h
                  </div>
                </div>
              </div>

              <div className="att-table-card">
                <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>Daily Location Breakdown</h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Sources — Self: {reportData.totals?.source_breakdown?.SELF ?? 0} · HR: {reportData.totals?.source_breakdown?.HR ?? 0} · Auto: {reportData.totals?.source_breakdown?.AUTO ?? 0}
                  </span>
                </div>
                <div className="att-table-card__table-wrapper">
                  {(reportData.timeline || []).length === 0 ? (
                    <div style={{ padding: '32px' }}>
                      <EmptyState icon={MapPin} title="No records in this period" hint="No attendance entries matched the selected date range and work location." />
                    </div>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Total</th>
                          <th>WFO</th>
                          <th>WFH</th>
                          <th>Client Site</th>
                          <th>Other</th>
                          <th>Worked Hours</th>
                          <th>Overtime Hours</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportData.timeline.map((row) => (
                          <tr key={row.date}>
                            <td className="att-cell--date">{formatDateDisplay(row.date)}</td>
                            <td><strong>{row.total}</strong></td>
                            <td>{row.OFFICE}</td>
                            <td>{row.HOME}</td>
                            <td>{row.CLIENT}</td>
                            <td>{row.OTHER}</td>
                            <td>{row.worked_hours}h</td>
                            <td>{row.overtime_hours > 0 ? `+${row.overtime_hours}h` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {/* ── Employee Today Action Banner ── */}
      {isEmployeeRole && !todayRecord && (
        <div className="att-hero-card">
          <div className="att-hero-card__left">
            <span className="att-hero-card__tag">Today's Attendance</span>
            <h2 className="att-hero-card__title">You haven't checked in today yet</h2>
            <p className="att-hero-card__desc">
              Mark your check-in to record your daily working hours and feed your payroll calculations.
            </p>
          </div>
          <div className="att-hero-card__right">
            <button
              className="att-hero-card__btn att-hero-card__btn--in"
              onClick={handleSelfCheckIn}
              disabled={actionLoading}
            >
              <Clock size={18} />
              <span>{actionLoading ? 'Checking In...' : 'Mark Check In'}</span>
            </button>
          </div>
        </div>
      )}
      {isEmployeeRole && todayRecord && !todayRecord.check_out && (
        <div className="att-hero-card" style={{ background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' }}>
          <div className="att-hero-card__left">
            <span className="att-hero-card__tag" style={{ color: '#86efac' }}>
              Currently Checked In{todayRecord.session_count > 1 ? ` · Session ${todayRecord.session_count}` : ''}
            </span>
            <h2 className="att-hero-card__title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span>Working since {formatTimeDisplay(todayRecord.active_session_check_in || todayRecord.check_in)} IST</span>
              <WorkLocationBadge location={todayRecord.work_location} compact />
            </h2>
            <p className="att-hero-card__desc">
              {todayRecord.worked_hours ? `Previous sessions today: ${formatWorkedDisplay(todayRecord.worked_hours)}. ` : ''}
              Remember to mark check-out when this session ends to finalize your worked hours.
            </p>
          </div>
          <div className="att-hero-card__right">
            <button
              className="att-hero-card__btn att-hero-card__btn--out"
              onClick={handleSelfCheckOut}
              disabled={actionLoading}
            >
              <Clock size={18} />
              <span>{actionLoading ? 'Checking Out...' : 'Mark Check Out'}</span>
            </button>
          </div>
        </div>
      )}
      {isEmployeeRole && todayRecord && todayRecord.check_out && (
        <div className="att-hero-card" style={{ background: 'linear-gradient(135deg, #065f46 0%, #047857 100%)' }}>
          <div className="att-hero-card__left">
            <span className="att-hero-card__tag" style={{ color: '#a7f3d0' }}>
              Session Completed · {todayRecord.session_count || 1} {(todayRecord.session_count || 1) === 1 ? 'Session' : 'Sessions'} Today
            </span>
            <h2 className="att-hero-card__title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span>Worked {formatWorkedDisplay(todayRecord.worked_hours)} ({formatTimeDisplay(todayRecord.check_in)} – {formatTimeDisplay(todayRecord.check_out)} IST)</span>
              <WorkLocationBadge location={todayRecord.work_location} compact />
            </h2>
            <p className="att-hero-card__desc">
              Rejoining work again today? Click Check In Again to start a new session — your total daily hours will update automatically.
            </p>
          </div>
          <div className="att-hero-card__right">
            <button
              className="att-hero-card__btn att-hero-card__btn--in"
              onClick={handleSelfCheckIn}
              disabled={actionLoading}
            >
              <Clock size={18} />
              <span>{actionLoading ? 'Checking In...' : 'Check In Again'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── 2. Filters & Controls Row ── */}
      <div className="att-controls">
        <div className="att-controls__left">
          {/* Status Filter */}
          <div className="att-controls__select-wrap">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="ALL">All statuses</option>
              <option value="PRESENT">Present</option>
              <option value="LATE">Late</option>
              <option value="MISSING_CHECKOUT">Missing checkout</option>
              <option value="MANUAL_EDIT">Manual edit</option>
            </select>
            <ChevronDown size={14} className="att-controls__select-icon" />
          </div>

          {/* Work Location Filter */}
          <div className="att-controls__select-wrap">
            <select
              value={workLocationFilter}
              onChange={(e) => setWorkLocationFilter(e.target.value)}
              aria-label="Filter by work location"
            >
              <option value="ALL">All Locations</option>
              {WORK_LOCATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.shortLabel}</option>
              ))}
            </select>
            <ChevronDown size={14} className="att-controls__select-icon" />
          </div>

          {/* Employee Filter - HR / Admin only */}
          {!isEmployeeRole && (
            <div className="att-controls__select-wrap">
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                aria-label="Filter by employee"
              >
                <option value="ALL">All Employees</option>
                {employeeOptions.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="att-controls__select-icon" />
            </div>
          )}

          {/* Date Picker Input */}
          <div className="att-controls__date-picker">
            <Calendar size={15} className="att-controls__calendar-icon" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Select attendance date"
            />
          </div>

          {dateFilter && (
            <button
              className="att-controls__clear-date"
              onClick={() => setDateFilter('')}
              title="View all dates"
            >
              Show All Dates
            </button>
          )}

          {/* Search Box - HR / Admin only */}
          {!isEmployeeRole && (
            <div className="att-controls__search-box">
              <Search size={14} color="#9ca3af" />
              <input
                type="text"
                placeholder="Search employee..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="att-controls__right">
          <span className="att-controls__count-badge">
            {pagination.totalItems} record(s)
          </span>
        </div>
      </div>

      {/* ── 3. Table Card ── */}
      <div className="att-table-card">
        <div className="att-table-card__table-wrapper">
          {loading ? (
            <div style={{ padding: '24px' }}>
              <Skeleton variant="row" count={7} />
            </div>
          ) : displayAttendance.length === 0 ? (
            <div style={{ padding: '40px 16px' }}>
              <EmptyState
                icon={Clock}
                title="No attendance records found"
                hint={searchQuery || dateFilter || statusFilter !== 'ALL' || workLocationFilter !== 'ALL' || (!isEmployeeRole && employeeFilter !== 'ALL') ? "Try adjusting your filters or date selection." : "Record check-ins or manual attendance to start tracking."}
                actionLabel={searchQuery || dateFilter || statusFilter !== 'ALL' || workLocationFilter !== 'ALL' || (!isEmployeeRole && employeeFilter !== 'ALL') ? "Clear Filters" : (canCorrect ? "Record Attendance" : undefined)}
                onAction={() => {
                  if (searchQuery || dateFilter || statusFilter !== 'ALL' || workLocationFilter !== 'ALL' || (!isEmployeeRole && employeeFilter !== 'ALL')) {
                    setSearchQuery('');
                    setDateFilter('');
                    setStatusFilter('ALL');
                    setWorkLocationFilter('ALL');
                    setEmployeeFilter('ALL');
                  } else if (canCorrect) {
                    handleOpenCreate();
                  }
                }}
              />
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  {!isEmployeeRole && <th>Employee</th>}
                  <th>Date</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Worked</th>
                  {isOvertimeEnabled && <th>Overtime</th>}
                  <th>Location</th>
                  <th>Status</th>
                  {canCorrect && <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {displayAttendance.map((rec) => {
                  const empName = rec.employee_name || `${rec.employee?.first_name || ''} ${rec.employee?.last_name || ''}`.trim() || 'Employee';
                  const empCode = rec.employee_code || rec.employee?.employee_code || '';

                  return (
                    <tr key={rec.id}>
                      {/* Employee - HR / Admin only */}
                      {!isEmployeeRole && (
                        <td>
                          <div className="att-cell--emp">
                            <span className="att-cell__name">{empName}</span>
                            {empCode && (
                              <span className="att-cell__meta">{empCode}</span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Date */}
                      <td className="att-cell--date">
                        {formatDateDisplay(rec.attendance_date)}
                      </td>

                      {/* Check In */}
                      <td className="att-cell--time">
                        {formatTimeDisplay(rec.check_in)}
                      </td>

                      {/* Check Out */}
                      <td className="att-cell--time">
                        {formatTimeDisplay(rec.check_out)}
                      </td>

                      {/* Worked Duration */}
                      <td className="att-cell--worked">
                        {formatWorkedDisplay(rec.worked_hours)}
                      </td>

                      {/* Overtime */}
                      {isOvertimeEnabled && (
                      <td
                        className={`att-cell--overtime ${
                          rec.overtime_hours && Number(rec.overtime_hours) > 0
                            ? 'att-cell--overtime--positive'
                            : 'att-cell--overtime--none'
                        }`}
                      >
                        {formatOvertimeDisplay(rec.overtime_hours)}
                      </td>
                      )}

                      {/* Work Location */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <WorkLocationBadge location={rec.work_location} />
                          {rec.work_location_note && (
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{rec.work_location_note}</span>
                          )}
                        </div>
                      </td>

                      {/* Status Pill */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {renderStatusBadge(rec.status)}
                          {rec.source === 'AUTO' && (
                            <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '999px', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                              AUTO
                            </span>
                          )}
                          {rec.is_manual_override && (
                            <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '999px', background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', fontWeight: 600 }}>
                              Manual
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Actions - HR / Admin only */}
                      {canCorrect && (
                        <td style={{ textAlign: 'right', paddingRight: '1.5rem' }}>
                          <button
                            className="att-cell__edit-btn"
                            onClick={() => handleOpenEdit(rec)}
                            title="Edit / Correct attendance"
                            aria-label={`Edit attendance for ${empName}`}
                          >
                            <Edit2 size={15} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Server-Side Pagination Controls */}
        <Pagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="records"
          pageSizeOptions={[5, 10, 20, 50]}
        />
      </div>
      </>
      )}

      {/* ── 4. Add / Correct Attendance Modal ── */}
      {isModalOpen && (
        <div className="att-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="att-modal" onClick={(e) => e.stopPropagation()}>
            <div className="att-modal__header">
              <h2 className="att-modal__title">
                {modalMode === 'create' ? 'Add Attendance Record' : 'Correct Attendance Record'}
              </h2>
              <button
                className="att-modal__close-btn"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="att-modal__body">
                {modalError && (
                  <div className="att-modal__error-box">
                    <AlertCircle size={16} />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* Employee Selection */}
                <div className="att-modal__field">
                  <label>Employee *</label>
                  <select
                    required
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                  >
                    <option value="">Select Employee</option>
                    {employeeOptions.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Attendance Date */}
                <div className="att-modal__field">
                  <label>Attendance Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.attendanceDate}
                    onChange={(e) => setFormData({ ...formData, attendanceDate: e.target.value })}
                  />
                </div>

                {/* Check In / Out Row */}
                <div className="att-modal__field-row">
                  <div className="att-modal__field">
                    <label>Check In Time *</label>
                    <input
                      type="time"
                      required
                      value={formData.checkInTime}
                      onChange={(e) => setFormData({ ...formData, checkInTime: e.target.value })}
                    />
                  </div>

                  <div className="att-modal__field">
                    <label>Check Out Time</label>
                    <input
                      type="time"
                      value={formData.checkOutTime}
                      onChange={(e) => setFormData({ ...formData, checkOutTime: e.target.value })}
                    />
                  </div>
                </div>

                {/* Calculated Duration Strip */}
                <div className="att-modal__summary-strip">
                  <div className="att-modal__summary-item">
                    <span className="att-modal__summary-label">Worked Duration:</span>
                    <span className="att-modal__summary-val">{computedModalHours.worked}</span>
                  </div>
                  <div className="att-modal__summary-item">
                    <span className="att-modal__summary-label">Overtime (+8h):</span>
                    <span className="att-modal__summary-val att-modal__summary-val--ot">
                      {computedModalHours.overtime}
                    </span>
                  </div>
                </div>

                {/* Status & Work Location Row */}
                <div className="att-modal__field-row">
                  <div className="att-modal__field">
                    <label>Status Classification</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    >
                      <option value="PRESENT">Present (Standard)</option>
                      <option value="LATE">Late Arrival</option>
                      <option value="MISSING_CHECKOUT">Missing Checkout</option>
                      <option value="MANUAL_EDIT">Manual Correction</option>
                    </select>
                  </div>

                  <div className="att-modal__field">
                    <label>Work Location</label>
                    <select
                      value={formData.workLocation}
                      onChange={(e) => setFormData({ ...formData, workLocation: e.target.value })}
                    >
                      {WORK_LOCATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Work Location Note & Overtime Approval */}
                <div className="att-modal__field-row">
                  <div className="att-modal__field">
                    <label>Work Location Note (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Client HQ / Home office"
                      value={formData.workLocationNote}
                      onChange={(e) => setFormData({ ...formData, workLocationNote: e.target.value })}
                    />
                  </div>
                  <div className="att-modal__field" style={{ justifyContent: 'flex-end', paddingBottom: '0.45rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', marginBottom: 0 }}>
                      <input
                        type="checkbox"
                        checked={formData.overtimeApproved}
                        onChange={(e) => setFormData({ ...formData, overtimeApproved: e.target.checked })}
                      />
                      <span>Approve Overtime Hours for Payroll</span>
                    </label>
                  </div>
                </div>

                {/* Reason / Note */}
                <div className="att-modal__field">
                  <label>Correction Reason / Remarks (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Card reader offline / biometric glitch"
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  />
                </div>
              </div>

              <div className="att-modal__footer">
                <button
                  type="button"
                  className="att-modal__cancel-btn"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="att-modal__submit-btn"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : modalMode === 'create' ? 'Save Record' : 'Update Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Auto Attendance Logs Modal ── */}
      {showAutoLogs && (
        <div className="att-modal-backdrop" onClick={() => setShowAutoLogs(false)}>
          <div className="att-modal" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="att-modal__header">
              <h2 className="att-modal__title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Bot size={18} />
                <span>Automatic Attendance Logs</span>
              </h2>
              <button type="button" className="att-modal__close-btn" onClick={() => setShowAutoLogs(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="att-modal__body">
              {autoLogsLoading ? (
                <Skeleton variant="row" count={4} />
              ) : autoLogs.length === 0 ? (
                <EmptyState icon={History} title="No automation runs yet" hint="Automatic attendance runs daily or manually from the Attendance header." />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', fontSize: '0.84rem', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                        <th style={{ padding: '0.5rem' }}>Date</th>
                        <th style={{ padding: '0.5rem' }}>Trigger</th>
                        <th style={{ padding: '0.5rem' }}>Status</th>
                        <th style={{ padding: '0.5rem' }}>Marked</th>
                        <th style={{ padding: '0.5rem' }}>Skipped</th>
                        <th style={{ padding: '0.5rem' }}>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {autoLogs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.5rem', fontWeight: 600 }}>{log.target_date || formatDateDisplay(log.created_at)}</td>
                          <td style={{ padding: '0.5rem' }}>{log.trigger_type}</td>
                          <td style={{ padding: '0.5rem' }}>{log.status}</td>
                          <td style={{ padding: '0.5rem', color: '#15803d', fontWeight: 600 }}>{log.marked_count}</td>
                          <td style={{ padding: '0.5rem' }}>{log.skipped_count}</td>
                          <td style={{ padding: '0.5rem', color: '#64748b' }}>{log.summary_note || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="att-modal__footer">
              <button type="button" className="att-modal__cancel-btn" onClick={() => setShowAutoLogs(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. Work Location Picker Modal ── */}
      <WorkLocationModal
        isOpen={showLocationPicker}
        action={pendingAction || 'checkin'}
        selectedLocation={selectedLocation}
        locationNote={locationNote}
        onLocationNoteChange={setLocationNote}
        onSelectLocation={setSelectedLocation}
        onConfirm={handleLocationConfirm}
        onClose={() => {
          setShowLocationPicker(false);
          setPendingAction(null);
        }}
        loading={actionLoading}
      />
    </div>
  );
}
