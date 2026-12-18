import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Download, Eye, X, Building2, Calculator } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useModules } from '../../../hooks/useModules.js';

const MONTHS = [
  { value: '', label: 'All Months' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

function getFinancialYearOptions() {
  const yr = new Date().getFullYear();
  return [
    { value: '', label: 'All Financial Years' },
    { value: `${yr}-${String(yr + 1).slice(-2)}`, label: `FY ${yr}-${String(yr + 1).slice(-2)}` },
    { value: `${yr - 1}-${String(yr).slice(-2)}`, label: `FY ${yr - 1}-${String(yr).slice(-2)}` },
    { value: `${yr - 2}-${String(yr - 1).slice(-2)}`, label: `FY ${yr - 2}-${String(yr - 1).slice(-2)}` },
  ];
}

function fmtINR(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function EmployeePayslipsTab({ employeeId, isSelf = false }) {
  const toast = useToast();
  const { isHrmsEnabled } = useModules();
  const downloadEnabled = !isSelf || isHrmsEnabled('employeePayslipDownloadEnabled');

  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [financialYear, setFinancialYear] = useState('');
  const [month, setMonth] = useState('');
  const [selectedSlip, setSelectedSlip] = useState(null);

  const loadPayslips = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (financialYear) params.financial_year = financialYear;
      if (month) params.month = month;

      let items = [];
      if (isSelf) {
        const res = await api.get('/me/payslips', { params });
        items = res.data?.data || [];
      } else if (employeeId) {
        const res = await api.get('/payslips', { params: { employee_id: employeeId, limit: 50 } });
        items = res.data?.data || [];
        if (month) {
          items = items.filter((p) => new Date(p.period_start).getUTCMonth() + 1 === Number(month));
        }
        if (financialYear) {
          const startYr = parseInt(financialYear.slice(0, 4), 10);
          const fyStart = new Date(Date.UTC(startYr, 3, 1));
          const fyEnd = new Date(Date.UTC(startYr + 1, 2, 31, 23, 59, 59));
          items = items.filter((p) => {
            const d = new Date(p.period_start);
            return d >= fyStart && d <= fyEnd;
          });
        }
      }
      setPayslips(items);
    } catch {
      setPayslips([]);
    } finally {
      setLoading(false);
    }
  }, [isSelf, employeeId, financialYear, month]);

  useEffect(() => {
    loadPayslips();
  }, [loadPayslips]);

  const handleViewDetails = async (ps) => {
    const hasFullMath =
      ps.calculation_inputs &&
      Array.isArray(ps.lines) &&
      ps.lines.length > 0 &&
      ps.lines.every((l) => l.calculation_explanation);
    if (hasFullMath) {
      setSelectedSlip(ps);
      return;
    }
    try {
      const endpoint = isSelf ? `/me/payslips/${ps.id}` : `/payslips/${ps.id}`;
      const res = await api.get(endpoint, { timeout: 30000 });
      setSelectedSlip(res.data?.data || ps);
    } catch {
      setSelectedSlip(ps);
    }
  };

  const handleDownloadPdf = async (ps) => {
    if (!downloadEnabled) {
      toast.error('Payslip PDF download is disabled by your organisation.');
      return;
    }
    try {
      const endpoint = isSelf ? `/me/payslips/${ps.id}/pdf` : `/payslips/${ps.id}/pdf`;
      const res = await api.get(endpoint, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const period = String(ps.period_start || '').slice(0, 10);
      link.setAttribute('download', `payslip-${ps.employee_code || ps.id}-${period}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download payslip PDF');
    }
  };

  return (
    <div style={{ background: '#fff', borderRadius: '16px', padding: '1.35rem 1.5rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
            {isSelf ? 'My Published Payslips' : 'Published & Computed Payslips'} ({payslips.length})
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            {isSelf
              ? 'Only finalised and published payslips appear here. Filter by financial year or month.'
              : 'Historical payslips remain locked even if the employee salary structure changes later.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            value={financialYear}
            onChange={(e) => setFinancialYear(e.target.value)}
            aria-label="Filter by financial year"
            style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.83rem' }}
          >
            {getFinancialYearOptions().map((fy) => (
              <option key={fy.value} value={fy.value}>{fy.label}</option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Filter by month"
            style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.83rem' }}
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <p style={{ color: '#64748b', fontSize: '0.875rem' }}>Loading payslips...</p>
      ) : payslips.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b' }}>
          <FileText size={28} style={{ opacity: 0.45, marginBottom: '0.5rem' }} />
          <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No published payslips found</p>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem' }}>
            Try clearing filters or wait for payroll finalisation.
          </p>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Pay Period</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Present Days</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Overtime</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Gross</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Deductions</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Net Pay</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b' }}>Status</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.75rem', color: '#64748b', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {payslips.map((ps) => {
                const otAmt = ps.breakdown?.overtime_earnings || 0;
                return (
                  <tr key={ps.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.8rem 0.9rem', fontWeight: 600, color: '#0f172a', fontSize: '0.85rem' }}>
                      {String(ps.period_start || '').slice(0, 10)} → {String(ps.period_end || '').slice(0, 10)}
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', color: '#475569', fontSize: '0.85rem' }}>
                      {ps.worked_days} days
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', color: otAmt > 0 ? '#d97706' : '#94a3b8', fontWeight: 600, fontSize: '0.85rem' }}>
                      {otAmt > 0 ? fmtINR(otAmt) : '—'}
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', color: '#334155', fontSize: '0.85rem' }}>
                      {fmtINR(ps.gross_salary ?? ps.gross)}
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', color: '#dc2626', fontSize: '0.85rem' }}>
                      -{fmtINR(ps.total_deductions ?? ps.deductions)}
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', fontWeight: 700, color: '#059669', fontSize: '0.85rem' }}>
                      {fmtINR(ps.net_salary ?? ps.net)}
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem' }}>
                      <span
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          background: ps.status === 'PAID' ? '#ecfdf5' : '#eff6ff',
                          color: ps.status === 'PAID' ? '#059669' : '#2563eb',
                        }}
                      >
                        {ps.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.8rem 0.9rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleViewDetails(ps)}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            padding: '0.32rem 0.6rem',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: '#334155',
                          }}
                        >
                          <Eye size={13} /> Breakdown
                        </button>
                        {downloadEnabled && (
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(ps)}
                            style={{
                              background: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              borderRadius: '6px',
                              padding: '0.32rem 0.6rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              color: '#1d4ed8',
                            }}
                          >
                            <Download size={13} /> PDF
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Detailed Salary Breakdown Modal */}
      {selectedSlip && (
        <div
          onClick={() => setSelectedSlip(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '1rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '640px',
              maxHeight: '88vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }}
          >
            <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafbfc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Building2 size={18} color="#2357fe" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                    {selectedSlip.organization?.name || 'Payslip Breakdown'}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {selectedSlip.employee_name} ({selectedSlip.employee_code}) &bull; {String(selectedSlip.period_start || '').slice(0, 10)} to {String(selectedSlip.period_end || '').slice(0, 10)}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedSlip(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', fontSize: '0.8rem' }}>
                <div><span style={{ color: '#64748b' }}>Designation:</span> <strong>{selectedSlip.designation || '—'}</strong></div>
                <div><span style={{ color: '#64748b' }}>Department:</span> <strong>{selectedSlip.department || '—'}</strong></div>
                <div><span style={{ color: '#64748b' }}>PAN:</span> <strong>{selectedSlip.pan_number || '—'}</strong></div>
                <div><span style={{ color: '#64748b' }}>Working / Present:</span> <strong>{selectedSlip.working_days} / {selectedSlip.present_days}d</strong></div>
                <div><span style={{ color: '#64748b' }}>Leave Days:</span> <strong>{selectedSlip.leave_days ?? 0}d</strong></div>
                <div><span style={{ color: '#64748b' }}>Status:</span> <strong>{selectedSlip.status}</strong></div>
              </div>

              {selectedSlip.calculation_inputs && (
                <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '10px', padding: '0.8rem 0.95rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: 700, color: '#5b21b6', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <Calculator size={14} /> How This Payslip Was Calculated
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.5rem 0.85rem', fontSize: '0.79rem', color: '#334155' }}>
                    {selectedSlip.calculation_inputs.contract_wage != null && (
                      <div><span style={{ color: '#64748b' }}>Monthly Base Wage:</span> <strong>{fmtINR(selectedSlip.calculation_inputs.contract_wage)}</strong></div>
                    )}
                    <div><span style={{ color: '#64748b' }}>Worked Hours:</span> <strong>{selectedSlip.calculation_inputs.worked_hours ?? 0} hrs</strong></div>
                    <div><span style={{ color: '#64748b' }}>Approved OT Hours:</span> <strong>+{selectedSlip.calculation_inputs.overtime_hours ?? 0} hrs</strong></div>
                    <div><span style={{ color: '#64748b' }}>Schedule:</span> <strong>{selectedSlip.calculation_inputs.schedule_name || `${selectedSlip.calculation_inputs.weekly_hours || 40}h/wk`}</strong></div>
                  </div>
                </div>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                    <th style={{ padding: '0.5rem', textAlign: 'left' }}>Component</th>
                    <th style={{ padding: '0.5rem', textAlign: 'left' }}>How Calculated</th>
                    <th style={{ padding: '0.5rem', textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedSlip.lines || []).map((l, idx) => (
                    <tr key={`${l.code}-${idx}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.5rem', fontWeight: 500, color: '#0f172a' }}>
                        {l.name} <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>({l.code})</span>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{l.category}</div>
                      </td>
                      <td style={{ padding: '0.5rem', color: '#475569', fontSize: '0.78rem' }}>
                        {l.calculation_explanation || (l.computation_type === 'PERCENTAGE' && l.rate != null ? `${l.rate}% × base` : l.computation_type || '—')}
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 600, color: l.category === 'DEDUCTION' || l.amount < 0 ? '#dc2626' : '#0f172a' }}>
                        {fmtINR(l.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ecfdf5', padding: '0.9rem 1rem', borderRadius: '10px', border: '1px solid #a7f3d0' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#065f46', fontWeight: 600 }}>NET TAKE-HOME SALARY</div>
                  <div style={{ fontSize: '0.78rem', color: '#047857' }}>
                    Gross: {fmtINR(selectedSlip.gross)} &bull; Deductions: {fmtINR(selectedSlip.deductions)}
                  </div>
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#065f46' }}>
                  {fmtINR(selectedSlip.net)}
                </div>
              </div>
            </div>

            <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button onClick={() => setSelectedSlip(null)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                Close
              </button>
              {downloadEnabled && (
                <button
                  onClick={() => handleDownloadPdf(selectedSlip)}
                  style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} /> Download PDF
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
