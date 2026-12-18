import React, { useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, Printer, Calculator } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import './PayslipDetailPage.scss';

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export default function PayslipDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);

  const {
    data: slip,
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['payslip', id],
    queryFn: async ({ signal }) => {
      const res = await api.get(`/payslips/${id}`, { signal, timeout: 30000 });
      return res.data.data;
    },
    enabled: Boolean(id),
    staleTime: 60 * 1000,
    retry: 1,
  });

  const error = queryError?.response?.data?.error?.message || (queryError ? 'Failed to load payslip' : '');

  if (loading) {
    return (
      <div className="psd-page">
        <p className="psd-note">Loading payslip…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="psd-page">
        <p className="psd-note psd-note--error">
          {error}{' '}
          <button type="button" className="psd-btn psd-btn--ghost" style={{ marginLeft: '0.75rem' }} onClick={() => refetch()}>
            Retry
          </button>
        </p>
      </div>
    );
  }
  if (!slip) return null;

  const earnings = slip.lines.filter((l) => l.category === 'BASIC' || l.category === 'ALLOWANCE');
  const deductions = slip.lines.filter(
    (l) => l.category === 'DEDUCTION' || l.category === 'EMPLOYER_CONTRIB'
  );

  const computationLabel = (line) => {
    if (line.calculation_explanation) {
      return line.calculation_explanation;
    }
    if (line.computation_type === 'PERCENTAGE' && line.rate != null) {
      return `${line.rate}% × ${line.base_amount != null ? inr(line.base_amount) : 'base'}`;
    }
    if (line.computation_type === 'FIXED') return 'Fixed amount';
    if (line.computation_type === 'FORMULA') return line.formula ? `Formula: ${line.formula}` : 'Formula';
    return '—';
  };

  const handlePrint = () => setTimeout(() => window.print(), 150);

  const handlePdf = async () => {
    setDownloading(true);
    try {
      const res = await api.get(`/payslips/${slip.id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `payslip-${slip.employee_code || slip.id}-${String(slip.period_start).slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download the payslip PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const handleBack = () => {
    const batchId = location.state?.payrunId || slip.payrun_id;
    if (batchId) {
      navigate(`/payruns?batch=${batchId}`);
    } else {
      navigate(-1);
    }
  };

  const calc = slip.calculation_inputs || {};

  return (
    <div className="psd-page">
      <div className="psd-topbar no-print">
        <button type="button" className="psd-back" onClick={handleBack}>
          <ArrowLeft size={15} /> Back to Payrun
        </button>
        <div className="psd-topbar__actions">
          <button type="button" className="psd-btn psd-btn--ghost" onClick={handlePdf} disabled={downloading}>
            <Download size={15} /> {downloading ? 'Generating...' : 'Download PDF'}
          </button>
          <button type="button" className="psd-btn psd-btn--primary" onClick={handlePrint}>
            <Printer size={15} /> Print
          </button>
        </div>
      </div>

      <div className="psd-identity no-print">
        <div className="psd-id">
          <label>Employee</label>
          <p>{slip.employee_name} ({slip.employee_code})</p>
        </div>
        <div className="psd-id">
          <label>Department &amp; Role</label>
          <p>{slip.department || 'General'} · {slip.designation || 'Staff'}</p>
        </div>
        <div className="psd-id">
          <label>Contract &amp; Base Wage</label>
          <p>{slip.contract_ref || '—'}{calc.contract_wage != null ? ` (${inr(calc.contract_wage)})` : ''}</p>
        </div>
        <div className="psd-id">
          <label>Payrun &amp; Structure</label>
          <p>{slip.payrun?.name || '—'} ({slip.payrun?.structure?.name || '—'})</p>
        </div>
        <div className="psd-id">
          <label>Period</label>
          <p>{fmtDate(slip.period_start)} → {fmtDate(slip.period_end)}</p>
        </div>
        <div className="psd-id">
          <label>Status</label>
          <p className={`psd-status psd-status--${slip.status?.toLowerCase()}`}>{slip.status}</p>
        </div>
      </div>

      {/* How This Payslip Was Calculated */}
      <div
        className="psd-computation no-print"
        style={{ marginBottom: '16px', padding: '18px 22px', background: '#f8fafc' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
          <Calculator size={16} color="#2357fe" />
          <span>How This Payslip Was Calculated</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', fontSize: '13px' }}>
          <div className="psd-id">
            <label>Monthly Base Wage</label>
            <p>{calc.contract_wage != null ? inr(calc.contract_wage) : '—'}</p>
          </div>
          <div className="psd-id">
            <label>Period Calendar Days</label>
            <p>{calc.period_days ?? slip.working_days ?? '—'} days</p>
          </div>
          <div className="psd-id">
            <label>Present Days</label>
            <p>{slip.present_days ?? slip.worked_days ?? 0} days</p>
          </div>
          <div className="psd-id">
            <label>Approved Leave Days</label>
            <p>{slip.leave_days ?? 0} days</p>
          </div>
          <div className="psd-id">
            <label>Total Worked Hours</label>
            <p>{calc.worked_hours ?? 0} hrs</p>
          </div>
          <div className="psd-id">
            <label>Approved Overtime</label>
            <p style={{ color: (calc.overtime_hours || 0) > 0 ? '#2357fe' : 'inherit' }}>
              +{calc.overtime_hours ?? 0} hrs
            </p>
          </div>
          <div className="psd-id">
            <label>PAN Number</label>
            <p>{slip.pan_number || 'Not Provided'}</p>
          </div>
          <div className="psd-id">
            <label>Schedule</label>
            <p>{calc.schedule_name || `${calc.weekly_hours || 40}h / week`}</p>
          </div>
        </div>
      </div>

      <div className="psd-computation">
        <div className="psd-print-header">
          <strong>Paypeople</strong>
          <span>Payslip — {fmtDate(slip.period_start)} → {fmtDate(slip.period_end)}</span>
        </div>

        <h2 className="psd-title">Salary Computation</h2>

        <div className="psd-columns">
          <div className="psd-col">
            <h3>Earnings</h3>
            <table className="psd-table">
              <tbody>
                {earnings.map((line) => (
                  <tr key={line.code}>
                    <td>
                      <span className="psd-line-name">{line.name}</span>
                      <span className="psd-line-code">{line.code}</span>
                    </td>
                    <td className="psd-line-comp">{computationLabel(line)}</td>
                    <td className="psd-line-amt">{inr(line.amount)}</td>
                  </tr>
                ))}
                <tr className="psd-gross-row">
                  <td colSpan={2}>Gross Salary</td>
                  <td className="psd-line-amt">{inr(slip.gross)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="psd-col">
            <h3>Deductions</h3>
            <table className="psd-table">
              <tbody>
                {deductions.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="psd-muted">No deductions</td>
                  </tr>
                ) : (
                  deductions.map((line) => (
                    <tr key={line.code}>
                      <td>
                        <span className="psd-line-name">{line.name}</span>
                        <span className="psd-line-code">{line.code}</span>
                      </td>
                      <td className="psd-line-comp">{computationLabel(line)}</td>
                      <td className="psd-line-amt psd-amt--neg">
                        {`−${inr(Math.abs(line.amount))}`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="psd-totals">
          <div className="psd-total">
            <label>Gross</label>
            <p>{inr(slip.gross)}</p>
          </div>
          <div className="psd-total psd-total--ded">
            <label>Deductions</label>
            <p>−{inr(slip.deductions)}</p>
          </div>
          <div className="psd-total psd-total--net">
            <label>Net Salary</label>
            <p>{inr(slip.net)}</p>
          </div>
        </div>

        <p className="psd-footnote">
          Rules executed in sequence: {slip.lines.map((l) => l.code).join(' → ')}
        </p>
      </div>
    </div>
  );
}
