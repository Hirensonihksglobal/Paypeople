import React, { useState, useEffect, useCallback } from 'react';
import { UserCheck, Plus, Edit2, Archive, RotateCcw, X, Mail, Phone } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';

const REFERENCE_TYPES = [
  { value: 'INTERNAL', label: 'Internal Employee Reference' },
  { value: 'PREVIOUS_EMPLOYER', label: 'Previous Employer' },
  { value: 'ACADEMIC', label: 'Academic' },
  { value: 'PERSONAL', label: 'Personal' },
  { value: 'OTHER', label: 'Other' },
];

const EMPTY_FORM = {
  reference_name: '',
  reference_employee_code: '',
  relationship: '',
  designation: '',
  company_name: '',
  contact_number: '',
  email: '',
  reference_type: 'INTERNAL',
  remarks: '',
};

export default function EmployeeReferencesTab({ employeeId }) {
  const toast = useToast();
  const [references, setReferences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRef, setEditingRef] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadReferences = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      const res = await api.get('/references', {
        params: {
          employee_id: employeeId,
          include_archived: includeArchived ? 'true' : 'false',
        },
      });
      setReferences(res.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load references');
    } finally {
      setLoading(false);
    }
  }, [employeeId, includeArchived]);

  useEffect(() => {
    loadReferences();
  }, [loadReferences]);

  const openCreate = () => {
    setEditingRef(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (ref) => {
    setEditingRef(ref);
    setForm({
      reference_name: ref.reference_name || '',
      reference_employee_code: ref.reference_employee_code || '',
      relationship: ref.relationship || '',
      designation: ref.designation || '',
      company_name: ref.company_name || '',
      contact_number: ref.contact_number || '',
      email: ref.email || '',
      reference_type: ref.reference_type || 'INTERNAL',
      remarks: ref.remarks || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.reference_name.trim() || !form.relationship.trim()) {
      toast.error('Reference Name and Relationship are required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        employee_id: employeeId,
        email: form.email.trim() || null,
      };
      if (editingRef) {
        await api.patch(`/references/${editingRef.id}`, payload);
        toast.success('Reference record updated!');
      } else {
        await api.post('/references', payload);
        toast.success('Reference added to employee history!');
      }
      setModalOpen(false);
      await loadReferences();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save reference');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchive = async (ref) => {
    try {
      await api.patch(`/references/${ref.id}/archive`, { archived: !ref.is_archived });
      toast.success(ref.is_archived ? 'Reference restored' : 'Reference archived (history preserved)');
      await loadReferences();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to archive reference');
    }
  };

  return (
    <div className="emp-profile__card">
      <div
        className="emp-profile__card-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}
      >
        <div>
          <h3 className="emp-profile__card-title">Internal &amp; Background References (HR Only)</h3>
          <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#64748b' }}>
            Historical reference records are never permanently deleted; archive outdated entries to retain full HR audit history.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#475569', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Show Archived History
          </label>
          <button
            type="button"
            className="emp-profile__doc-action-btn"
            style={{ background: '#2357fe', color: '#fff', borderColor: '#2357fe', fontWeight: 600 }}
            onClick={openCreate}
          >
            <Plus size={14} />
            <span>Add Reference</span>
          </button>
        </div>
      </div>

      <div style={{ padding: '16px 20px' }}>
        {loading ? (
          <p style={{ color: '#64748b', fontSize: '13.5px' }}>Loading reference history...</p>
        ) : references.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748b' }}>
            <UserCheck size={30} style={{ opacity: 0.45, marginBottom: '8px' }} />
            <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No references recorded yet</p>
            <p style={{ margin: '4px 0 0', fontSize: '12.5px' }}>
              Click &ldquo;Add Reference&rdquo; to log internal or previous employer references.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {references.map((ref) => {
              const typeLabel =
                REFERENCE_TYPES.find((t) => t.value === ref.reference_type)?.label || ref.reference_type;
              return (
                <div
                  key={ref.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    background: ref.is_archived ? '#f8fafc' : '#ffffff',
                    opacity: ref.is_archived ? 0.78 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px', color: '#0f172a' }}>{ref.reference_name}</strong>
                        {ref.reference_employee_code && (
                          <span className="emp-profile__code-pill">{ref.reference_employee_code}</span>
                        )}
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
                        {ref.designation || '—'} {ref.company_name ? `at ${ref.company_name}` : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        background: ref.is_archived ? '#e2e8f0' : '#eff6ff',
                        color: ref.is_archived ? '#475569' : '#1d4ed8',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {ref.is_archived ? 'Archived' : typeLabel}
                    </span>
                  </div>

                  <div style={{ fontSize: '12.5px', color: '#334155' }}>
                    <strong>Relationship:</strong> {ref.relationship}
                  </div>

                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '12px', color: '#475569' }}>
                    {ref.contact_number && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Phone size={12} /> {ref.contact_number}
                      </span>
                    )}
                    {ref.email && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Mail size={12} /> {ref.email}
                      </span>
                    )}
                  </div>

                  {ref.remarks && (
                    <p style={{ margin: 0, fontSize: '12px', color: '#475569', background: '#f8fafc', padding: '6px 8px', borderRadius: '6px' }}>
                      {ref.remarks}
                    </p>
                  )}

                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#64748b' }}>
                    <span>
                      Added {new Date(ref.added_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} by {ref.added_by_name}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="emp-profile__doc-action-btn" onClick={() => openEdit(ref)}>
                        <Edit2 size={12} /> Edit
                      </button>
                      <button type="button" className="emp-profile__doc-action-btn" onClick={() => handleToggleArchive(ref)}>
                        {ref.is_archived ? <RotateCcw size={12} /> : <Archive size={12} />}
                        {ref.is_archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="emp-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="emp-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="emp-modal__header">
              <div className="emp-modal__header-title">
                <UserCheck size={18} color="#2357fe" />
                <h2>{editingRef ? 'Update Reference Record' : 'Add Employee Reference'}</h2>
              </div>
              <button className="emp-modal__close-btn" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="emp-modal__body" style={{ padding: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Reference Name *</label>
                  <input required type="text" value={form.reference_name} onChange={(e) => setForm({ ...form, reference_name: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Reference Employee ID (if internal)</label>
                  <input type="text" value={form.reference_employee_code} onChange={(e) => setForm({ ...form, reference_employee_code: e.target.value })} placeholder="e.g. EMP-001" style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Relationship *</label>
                  <input required type="text" value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} placeholder="e.g. Former Reporting Manager" style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Reference Type</label>
                  <select value={form.reference_type} onChange={(e) => setForm({ ...form, reference_type: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
                    {REFERENCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Designation</label>
                  <input type="text" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Organisation / Company</label>
                  <input type="text" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Contact Number</label>
                  <input type="text" value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Email Address</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Remarks / Verification Notes</label>
                  <textarea rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>
              <div className="emp-modal__footer" style={{ padding: '14px 20px', display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #f1f5f9' }}>
                <button type="button" className="emp-modal__cancel-btn" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" className="emp-modal__save-btn" disabled={submitting}>
                  {submitting ? 'Saving...' : editingRef ? 'Save Changes' : 'Add Reference'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
