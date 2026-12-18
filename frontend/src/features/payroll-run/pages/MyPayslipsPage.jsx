import React from 'react';
import { useSelector } from 'react-redux';
import { FileSpreadsheet, Download, Calculator } from 'lucide-react';
import EmployeePayslipsTab from '../../employees/components/EmployeePayslipsTab.jsx';
import { useModules } from '../../../hooks/useModules.js';

export default function MyPayslipsPage() {
  const user = useSelector((s) => s.auth.user);
  const { isHrmsEnabled } = useModules();
  const downloadEnabled = isHrmsEnabled('employeePayslipDownloadEnabled');

  return (
    <div style={{ maxWidth: '1180px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          padding: '1.4rem 1.65rem',
          border: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.25rem' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'rgba(var(--primary-rgb, 124, 58, 237), 0.1)',
                color: 'var(--primary, #7c3aed)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileSpreadsheet size={18} />
            </span>
            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#0f172a' }}>My Payslips</h1>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#64748b' }}>
            View your finalised monthly payslips, inspect how earnings &amp; deductions were calculated, and download PDF statements.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '999px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: '#475569',
            }}
          >
            <Calculator size={14} color="var(--primary, #7c3aed)" />
            Rule-by-Rule Math Included
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '999px',
              background: downloadEnabled ? '#ecfdf5' : '#fef2f2',
              border: `1px solid ${downloadEnabled ? '#a7f3d0' : '#fecaca'}`,
              fontSize: '0.78rem',
              fontWeight: 600,
              color: downloadEnabled ? '#059669' : '#dc2626',
            }}
          >
            <Download size={14} />
            {downloadEnabled ? 'PDF Download Enabled' : 'PDF Download Disabled'}
          </span>
        </div>
      </div>

      {!user?.employee_id ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            padding: '2.5rem 1.5rem',
            border: '1px solid #e2e8f0',
            textAlign: 'center',
            color: '#64748b',
          }}
        >
          <FileSpreadsheet size={32} style={{ opacity: 0.45, marginBottom: '0.6rem' }} />
          <h3 style={{ margin: '0 0 0.35rem', color: '#0f172a', fontSize: '1.05rem' }}>No Employee Profile Linked</h3>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            Personal payslips are available for accounts linked to an employee record. Use <strong>Payruns</strong> to manage company payroll batches.
          </p>
        </div>
      ) : (
        <EmployeePayslipsTab employeeId={user.employee_id} isSelf />
      )}
    </div>
  );
}
