import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Users,
  UserCheck,
  UserMinus,
  UserPlus,
  Clock,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  XCircle,
  Home,
  Building2,
  Coffee,
  Sparkles,
  FileWarning,
  ClipboardCheck,
  BookOpen,
  UserCog,
  FileText,
  Award,
  Cake,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import Skeleton from '../../../components/ui/Skeleton.jsx';

const BAR_PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#ef4444', '#64748b'];

function formatShortDate(val) {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(val).slice(0, 10);
  }
}

function DistributionChart({ title, items = [], labelKey = 'label', colorOffset = 0, onItemClick }) {
  const maxCount = Math.max(1, ...items.map((i) => Number(i.count) || 0));
  const total = items.reduce((sum, i) => sum + (Number(i.count) || 0), 0);

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>{title}</h4>
        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>{total} total</span>
      </div>

      {items.length === 0 ? (
        <div style={{ fontSize: '0.82rem', color: '#94a3b8', padding: '1rem 0' }}>No matching records</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {items.slice(0, 7).map((item, idx) => {
            const count = Number(item.count) || 0;
            const pct = Math.round((count / maxCount) * 100);
            const barColor = BAR_PALETTE[(idx + colorOffset) % BAR_PALETTE.length];
            const label = item[labelKey] || item.label || item.month || 'N/A';

            return (
              <button
                key={`${label}-${idx}`}
                type="button"
                onClick={() => onItemClick?.(item)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '0.2rem 0',
                  textAlign: 'left',
                  cursor: onItemClick ? 'pointer' : 'default',
                  width: '100%',
                }}
                title="Click to drill down"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                  <span style={{ color: '#334155', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '75%' }}>
                    {label}
                  </span>
                  <span style={{ color: '#0f172a', fontWeight: 700 }}>{count}</span>
                </div>
                <div style={{ height: '7px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      minWidth: count > 0 ? '6px' : '0px',
                      height: '100%',
                      background: barColor,
                      borderRadius: '999px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HrmsOverviewSection({ parentDepartment = 'all', parentContractType = 'all', refreshKey = 0 }) {
  const navigate = useNavigate();
  const authUser = useSelector((s) => s.auth.user);
  const isSuperAdmin = authUser?.role === 'SYSTEM_ADMIN' || authUser?.role === 'ADMIN';

  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [filters, setFilters] = useState({
    organization_id: '',
    department_id: parentDepartment || 'all',
    branch: 'all',
    designation_id: 'all',
    employee_type: parentContractType || 'all',
  });

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      department_id: parentDepartment || 'all',
      employee_type: parentContractType || 'all',
    }));
  }, [parentDepartment, parentContractType]);

  useEffect(() => {
    Promise.all([
      api.get('/employees/departments').catch(() => ({ data: { data: [] } })),
      api.get('/employees/jobs').catch(() => ({ data: { data: [] } })),
    ]).then(([dRes, jRes]) => {
      setDepartments(Array.isArray(dRes.data?.data) ? dRes.data.data : []);
      setDesignations(Array.isArray(jRes.data?.data) ? jRes.data.data : []);
    });
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (isSuperAdmin && filters.organization_id) params.organization_id = filters.organization_id;
      if (filters.department_id && filters.department_id !== 'all') params.department_id = filters.department_id;
      if (filters.branch && filters.branch !== 'all') params.branch = filters.branch;
      if (filters.designation_id && filters.designation_id !== 'all') params.designation_id = filters.designation_id;
      if (filters.employee_type && filters.employee_type !== 'all') params.employee_type = filters.employee_type;

      const res = await api.get('/dashboard/hrms-overview', { params });
      setOverview(res.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load HRMS overview');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, filters, refreshKey]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const kpis = overview?.kpis || {};
  const charts = overview?.charts || {};
  const alerts = overview?.alerts || {};
  const orgOptions = overview?.filter_options?.organizations || [];
  const branchOptions = overview?.filter_options?.branches || [];

  const kpiCards = [
    { label: 'Total Employees', value: kpis.total_employees ?? 0, icon: Users, color: '#2563eb', bg: '#eff6ff', to: '/employees' },
    { label: 'Active Employees', value: kpis.active_employees ?? 0, icon: UserCheck, color: '#059669', bg: '#ecfdf5', to: '/employees' },
    { label: 'Inactive Employees', value: kpis.inactive_employees ?? 0, icon: UserMinus, color: '#64748b', bg: '#f1f5f9', to: '/employees' },
    { label: 'New Joiners (Month)', value: kpis.new_joiners_this_month ?? 0, icon: UserPlus, color: '#7c3aed', bg: '#f5f3ff', to: '/employees' },
    { label: 'On Probation', value: kpis.on_probation ?? 0, icon: Clock, color: '#d97706', bg: '#fffbeb', to: '/employees' },
    { label: 'On Notice Period', value: kpis.on_notice_period ?? 0, icon: AlertTriangle, color: '#dc2626', bg: '#fef2f2', to: '/employees' },
    { label: 'On Leave Today', value: kpis.on_leave_today ?? 0, icon: Calendar, color: '#ea580c', bg: '#fff7ed', to: '/timeoff' },
    { label: 'Present Today', value: kpis.present_today ?? 0, icon: CheckCircle2, color: '#16a34a', bg: '#f0fdf4', to: '/attendance' },
    { label: 'Absent Today', value: kpis.absent_today ?? 0, icon: XCircle, color: '#e11d48', bg: '#fff1f2', to: '/attendance' },
    { label: 'Working From Home', value: kpis.wfh_today ?? 0, icon: Home, color: '#0d9488', bg: '#f0fdfa', to: '/attendance' },
    { label: 'Working From Office', value: kpis.wfo_today ?? 0, icon: Building2, color: '#1d4ed8', bg: '#eff6ff', to: '/attendance' },
    { label: 'On Weekly Off', value: kpis.on_weekly_off_today ?? 0, icon: Coffee, color: '#475569', bg: '#f8fafc', to: '/attendance' },
    { label: 'On Holiday Today', value: kpis.on_holiday_today ?? 0, icon: Sparkles, color: '#9333ea', bg: '#faf5ff', to: '/timeoff' },
  ];

  const selectStyle = {
    padding: '0.45rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    fontSize: '0.82rem',
    color: '#0f172a',
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem', marginBottom: '1.5rem' }}>
      {/* HRMS Header & Dedicated Filters */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '1rem 1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.85rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>
            HRMS Workforce &amp; Attendance Overview
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            Live workforce snapshot as of {overview?.as_of_date || new Date().toISOString().slice(0, 10)} — click any card or alert to inspect records.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          {isSuperAdmin && orgOptions.length > 0 && (
            <select
              aria-label="Filter HRMS overview by organisation"
              style={selectStyle}
              value={filters.organization_id}
              onChange={(e) => setFilters((p) => ({ ...p, organization_id: e.target.value }))}
            >
              <option value="">Current Organisation</option>
              {orgOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter HRMS overview by department"
            style={selectStyle}
            value={filters.department_id}
            onChange={(e) => setFilters((p) => ({ ...p, department_id: e.target.value }))}
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter HRMS overview by branch"
            style={selectStyle}
            value={filters.branch}
            onChange={(e) => setFilters((p) => ({ ...p, branch: e.target.value }))}
          >
            <option value="all">All Branches</option>
            {branchOptions.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select
            aria-label="Filter HRMS overview by designation"
            style={selectStyle}
            value={filters.designation_id}
            onChange={(e) => setFilters((p) => ({ ...p, designation_id: e.target.value }))}
          >
            <option value="all">All Designations</option>
            {designations.map((j) => (
              <option key={j.id} value={j.id}>{j.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter HRMS overview by employment type"
            style={selectStyle}
            value={filters.employee_type}
            onChange={(e) => setFilters((p) => ({ ...p, employee_type: e.target.value }))}
          >
            <option value="all">All Employment Types</option>
            <option value="FULL_TIME">Full Time</option>
            <option value="PART_TIME">Part Time</option>
            <option value="CONTRACT">Contract</option>
            <option value="INTERN">Intern</option>
          </select>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            style={{
              ...selectStyle,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin-anim' : ''} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="dash-error-banner">
          <span>{error}</span>
          <button type="button" onClick={loadOverview}>Retry</button>
        </div>
      )}

      {/* 13 Clickable Employee KPI Cards */}
      {loading && !overview ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem' }}>
          <Skeleton variant="card" count={6} />
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '0.85rem' }}>
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => navigate(card.to)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '13px',
                    padding: '0.95rem 1rem',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>{card.label}</span>
                    <span
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: card.bg,
                        color: card.color,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={15} />
                    </span>
                  </div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>
                    {card.value}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 8 Interactive Visual Charts */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
            <DistributionChart title="Employees by Department" items={charts.by_department} colorOffset={0} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Employees by Designation" items={charts.by_designation} colorOffset={1} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Employees by Employment Type" items={charts.by_employment_type} colorOffset={2} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Gender Distribution" items={charts.by_gender} colorOffset={3} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Employee Joining Trends (6M)" items={charts.joining_trends} labelKey="month" colorOffset={1} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Employee Attrition Trends (6M)" items={charts.attrition_trends} labelKey="month" colorOffset={6} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Probation Status Distribution" items={charts.probation_status} colorOffset={2} onItemClick={() => navigate('/employees')} />
            <DistributionChart title="Employee Tenure Distribution" items={charts.tenure_distribution} colorOffset={4} onItemClick={() => navigate('/employees')} />
          </div>

          {/* 9 HR Alerts & Notifications Panels */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            {/* 1. Probation Ending Soon */}
            <AlertListCard
              title="Probation Ending Soon"
              icon={Clock}
              accent="#d97706"
              items={alerts.probation_ending_soon || []}
              emptyText="No probation confirmations due in 30 days."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.name} (${it.employee_code})`}
                  secondary={`Ends ${formatShortDate(it.probation_end_date)}`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 2. Notice Period Employees */}
            <AlertListCard
              title="Serving Notice Period"
              icon={AlertTriangle}
              accent="#dc2626"
              items={alerts.notice_period_employees || []}
              emptyText="No employees currently on notice period."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.name} (${it.employee_code})`}
                  secondary={`Last day ${formatShortDate(it.notice_period_end_date)}`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 3. Upcoming Work Anniversaries */}
            <AlertListCard
              title="Upcoming Work Anniversaries"
              icon={Award}
              accent="#7c3aed"
              items={alerts.upcoming_anniversaries || []}
              emptyText="No work anniversaries in the next 14 days."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.name} (${it.years} yr${it.years > 1 ? 's' : ''})`}
                  secondary={it.days_until === 0 ? 'Today!' : `In ${it.days_until} day(s) · ${it.date}`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 4. Upcoming Birthdays */}
            <AlertListCard
              title="Upcoming Birthdays"
              icon={Cake}
              accent="#ec4899"
              items={alerts.upcoming_birthdays || []}
              emptyText="No birthdays in the next 14 days."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={it.name}
                  secondary={it.days_until === 0 ? 'Today!' : `In ${it.days_until} day(s) · ${it.date}`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 5. Missing Joining Documents */}
            <AlertListCard
              title={`Missing Joining Documents (${alerts.missing_joining_documents_count ?? 0})`}
              icon={FileWarning}
              accent="#ea580c"
              items={alerts.missing_joining_documents || []}
              emptyText="All active employees have uploaded documents."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.name} (${it.employee_code})`}
                  secondary={`${it.department} · No files in vault`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 6. Pending Performance Reviews */}
            <AlertListCard
              title="Pending Performance Reviews"
              icon={ClipboardCheck}
              accent="#2563eb"
              items={alerts.pending_performance_reviews || []}
              emptyText="All review cycles are finalized."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.employee_name} — ${it.title}`}
                  secondary={`${it.status}${it.due_date ? ` · Due ${formatShortDate(it.due_date)}` : ''}`}
                  onClick={() => navigate('/performance')}
                />
              )}
            />

            {/* 7. Pending Policy Acknowledgements */}
            <AlertListCard
              title="Pending Policy Acknowledgements"
              icon={BookOpen}
              accent="#0d9488"
              items={alerts.pending_policy_acknowledgements || []}
              emptyText="All mandatory policies are acknowledged."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.title} (v${it.version_number})`}
                  secondary={`${it.pending_count} employee(s) pending`}
                  onClick={() => navigate('/policies')}
                />
              )}
            />

            {/* 8. Incomplete Profiles */}
            <AlertListCard
              title={`Incomplete Employee Profiles (${alerts.incomplete_profiles_count ?? 0})`}
              icon={UserCog}
              accent="#4f46e5"
              items={alerts.incomplete_profiles || []}
              emptyText="All employee profiles have Phone, DOB, PAN & Bank details."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.name} (${it.employee_code})`}
                  secondary={`Missing: ${(it.missing || []).join(', ')}`}
                  onClick={() => navigate(`/employees/${it.id}`)}
                />
              )}
            />

            {/* 9. Contracts Approaching Expiry */}
            <AlertListCard
              title="Contracts Approaching Expiry"
              icon={FileText}
              accent="#b45309"
              items={alerts.expiring_contracts || []}
              emptyText="No active contracts expiring within 45 days."
              renderItem={(it) => (
                <AlertRow
                  key={it.id}
                  primary={`${it.employee_name} (${it.reference})`}
                  secondary={`Expires ${formatShortDate(it.end_date)}`}
                  onClick={() => navigate(`/employees/${it.employee_id}`)}
                />
              )}
            />
          </div>
        </>
      )}
    </section>
  );
}

function AlertListCard({ title, icon: Icon, accent, items, emptyText, renderItem }) {
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '1rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Icon size={16} color={accent} />
          <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>{title}</h4>
        </div>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '0.15rem 0.5rem',
            borderRadius: '999px',
            background: '#f1f5f9',
            color: '#334155',
          }}
        >
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', padding: '0.4rem 0' }}>{emptyText}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '190px', overflowY: 'auto' }}>
          {items.slice(0, 6).map(renderItem)}
        </div>
      )}
    </div>
  );
}

function AlertRow({ primary, secondary, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.5rem',
        padding: '0.5rem 0.65rem',
        borderRadius: '8px',
        border: '1px solid #f1f5f9',
        background: '#f8fafc',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {primary}
        </div>
        <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{secondary}</div>
      </div>
      <ChevronRight size={14} color="#94a3b8" />
    </button>
  );
}
