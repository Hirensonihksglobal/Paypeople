import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import {
  BookOpen,
  Plus,
  Search,
  Download,
  CheckCircle2,
  Edit2,
  History,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';

export const POLICY_CATEGORY_OPTIONS = [
  { value: 'HR_POLICY', label: 'HR Policies' },
  { value: 'LEAVE_POLICY', label: 'Leave Policy' },
  { value: 'ATTENDANCE_POLICY', label: 'Attendance Policy' },
  { value: 'WFH_POLICY', label: 'Work From Home Policy' },
  { value: 'CODE_OF_CONDUCT', label: 'Code of Conduct' },
  { value: 'BEHAVIOUR_POLICY', label: 'Employee Behaviour Policy' },
  { value: 'IT_SECURITY', label: 'IT & Data Security Policy' },
  { value: 'SALARY_PAYROLL', label: 'Salary & Payroll Policy' },
  { value: 'REIMBURSEMENT', label: 'Reimbursement Policy' },
  { value: 'TRAVEL', label: 'Travel Policy' },
  { value: 'DISCIPLINARY', label: 'Disciplinary Policy' },
  { value: 'OTHER', label: 'Other Company Policies' },
];

export default function PoliciesPage() {
  const toast = useToast();
  const user = useSelector((s) => s.auth.user);
  const canManage = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER'].includes(user?.role);

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Reader / Acknowledgements / Editor modals
  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [ackReport, setAckReport] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'HR_POLICY',
    summary: '',
    content: '',
    effective_date: new Date().toISOString().slice(0, 10),
    requires_acknowledgement: true,
    publish: true,
    change_notes: '',
    create_new_version: true,
    file: null,
  });

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (categoryFilter !== 'ALL') params.category = categoryFilter;
      if (canManage && statusFilter !== 'ALL') params.status = statusFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const res = await api.get('/policies', { params });
      setPolicies(res.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load company policies');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter, searchQuery, canManage]);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  const openCreate = () => {
    setEditingPolicy(null);
    setForm({
      title: '',
      category: 'HR_POLICY',
      summary: '',
      content: '',
      effective_date: new Date().toISOString().slice(0, 10),
      requires_acknowledgement: true,
      publish: true,
      change_notes: 'Initial published version',
      create_new_version: true,
      file: null,
    });
    setEditorOpen(true);
  };

  const openEdit = (policy) => {
    setEditingPolicy(policy);
    setForm({
      title: policy.title,
      category: policy.category,
      summary: policy.summary || '',
      content: policy.latest_version?.content || '',
      effective_date: String(policy.effective_date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
      requires_acknowledgement: policy.requires_acknowledgement,
      publish: policy.status === 'PUBLISHED',
      change_notes: '',
      create_new_version: true,
      file: null,
    });
    setEditorOpen(true);
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('category', form.category);
      fd.append('summary', form.summary);
      fd.append('content', form.content);
      fd.append('effective_date', form.effective_date);
      fd.append('requires_acknowledgement', String(form.requires_acknowledgement));
      fd.append('publish', String(form.publish));
      if (form.change_notes) fd.append('change_notes', form.change_notes);
      if (form.file) fd.append('file', form.file);

      if (editingPolicy) {
        fd.append('status', form.publish ? 'PUBLISHED' : 'DRAFT');
        fd.append('create_new_version', String(form.create_new_version));
        await api.put(`/policies/${editingPolicy.id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('Policy updated!');
      } else {
        await api.post('/policies', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('Company policy created!');
      }
      setEditorOpen(false);
      await loadPolicies();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save policy');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (policy, nextStatus) => {
    try {
      await api.put(`/policies/${policy.id}`, { status: nextStatus, create_new_version: false });
      toast.success(`Policy marked as ${nextStatus}`);
      await loadPolicies();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to update policy status');
    }
  };

  const handleAcknowledge = async (policy) => {
    try {
      await api.post(`/policies/${policy.id}/acknowledge`);
      toast.success('Policy acknowledgement recorded!');
      setSelectedPolicy(null);
      await loadPolicies();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to acknowledge policy');
    }
  };

  const handleDownloadPdf = async (policy, versionNumber = null) => {
    try {
      const url = versionNumber
        ? `/policies/${policy.id}/pdf?version=${versionNumber}`
        : `/policies/${policy.id}/pdf`;
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', policy.latest_version?.pdf_original_name || `${policy.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download policy PDF');
    }
  };

  const handleViewAcknowledgements = async (policy) => {
    try {
      const res = await api.get(`/policies/${policy.id}/acknowledgements`);
      setAckReport(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load acknowledgements');
    }
  };

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '1.5rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700, color: '#0f172a' }}>Company Policies &amp; Handbooks</h1>
          <p style={{ margin: '0.25rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
            Published organisational policies, version history, PDF documents, and employee acknowledgements.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            style={{ background: 'var(--primary, #2357fe)', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.55rem 1.15rem', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> New Policy
          </button>
        )}
      </header>

      {/* Filter Bar */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem 1.1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.4rem 0.75rem', flex: '1 1 240px' }}>
          <Search size={14} color="#94a3b8" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search policies by title or keyword..."
            style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '0.85rem' }}
          />
        </div>

        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}>
          <option value="ALL">All Categories</option>
          {POLICY_CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>

        {canManage && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}>
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        )}
      </div>

      {/* Policies Grid */}
      {loading ? (
        <div style={{ padding: '2rem', color: '#64748b' }}>Loading company policies...</div>
      ) : policies.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
          <BookOpen size={32} style={{ opacity: 0.4, marginBottom: '8px' }} />
          <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No policies found</p>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>
            {canManage ? 'Create and publish company policies for your organisation.' : 'Published policies will appear here.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.15rem' }}>
          {policies.map((pol) => {
            const catLabel = POLICY_CATEGORY_OPTIONS.find((c) => c.value === pol.category)?.label || pol.category;
            return (
              <div
                key={pol.id}
                style={{
                  background: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1.2rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.9rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.55rem', borderRadius: '999px', background: '#eff6ff', color: '#1d4ed8' }}>
                      {catLabel}
                    </span>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '999px', background: '#f1f5f9', color: '#334155' }}>
                        v{pol.current_version}
                      </span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          background: pol.status === 'PUBLISHED' ? '#ecfdf5' : pol.status === 'ARCHIVED' ? '#f1f5f9' : '#fef3c7',
                          color: pol.status === 'PUBLISHED' ? '#047857' : pol.status === 'ARCHIVED' ? '#475569' : '#b45309',
                        }}
                      >
                        {pol.status}
                      </span>
                    </div>
                  </div>

                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.02rem', fontWeight: 700, color: '#0f172a' }}>{pol.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748b', lineHeight: 1.45 }}>
                    {pol.summary || pol.latest_version?.content?.slice(0, 110) || 'Click Read Policy to view details.'}
                  </p>
                </div>

                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.65rem' }}>
                    Effective: <strong>{String(pol.effective_date || '').slice(0, 10)}</strong>
                    {pol.requires_acknowledgement && (
                      <span style={{ marginLeft: '8px', color: pol.acknowledged_by_me ? '#059669' : '#d97706', fontWeight: 600 }}>
                        {user?.employee_id
                          ? pol.acknowledged_by_me
                            ? '• Acknowledged ✓'
                            : '• Acknowledgement Required'
                          : `• ${pol.acknowledgement_count} acknowledged`}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedPolicy(pol)}
                      style={{ flex: 1, padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Read Policy
                    </button>
                    {pol.latest_version?.has_pdf && (
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(pol)}
                        style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Download size={13} /> PDF
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(pol)}
                          style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                          title="Edit / New Version"
                        >
                          <Edit2 size={13} />
                        </button>
                        {pol.requires_acknowledgement && (
                          <button
                            type="button"
                            onClick={() => handleViewAcknowledgements(pol)}
                            style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                            title="View Acknowledgements"
                          >
                            <Users size={13} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reader Modal */}
      {selectedPolicy && (
        <div onClick={() => setSelectedPolicy(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafbfc' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>{selectedPolicy.title}</h2>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Version {selectedPolicy.current_version} &bull; Effective {String(selectedPolicy.effective_date || '').slice(0, 10)}
                </span>
              </div>
              <button onClick={() => setSelectedPolicy(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <div style={{ padding: '1.3rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {selectedPolicy.summary && (
                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.85rem', color: '#334155', borderLeft: '3px solid #2357fe' }}>
                  {selectedPolicy.summary}
                </div>
              )}
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: '0.9rem', color: '#1e293b' }}>
                {selectedPolicy.latest_version?.content || 'Please download the attached policy PDF document below.'}
              </div>

              {selectedPolicy.versions?.length > 1 && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <History size={14} /> Version History
                  </div>
                  {selectedPolicy.versions.map((v) => (
                    <div key={v.id} style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                      <span>v{v.version_number} ({String(v.effective_date || '').slice(0, 10)}) — {v.change_notes || 'Updated'}</span>
                      {v.has_pdf && (
                        <button type="button" onClick={() => handleDownloadPdf(selectedPolicy, v.version_number)} style={{ background: 'none', border: 'none', color: '#2357fe', cursor: 'pointer', fontWeight: 600 }}>
                          Download PDF
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ padding: '0.95rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                {selectedPolicy.latest_version?.has_pdf && (
                  <button type="button" onClick={() => handleDownloadPdf(selectedPolicy)} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Download size={14} /> Download PDF
                  </button>
                )}
                {canManage && selectedPolicy.status === 'PUBLISHED' && (
                  <button type="button" onClick={() => handleStatusChange(selectedPolicy, 'DRAFT')} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                    Unpublish
                  </button>
                )}
                {canManage && selectedPolicy.status !== 'ARCHIVED' && (
                  <button type="button" onClick={() => handleStatusChange(selectedPolicy, 'ARCHIVED')} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                    Archive
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {selectedPolicy.requires_acknowledgement &&
                  selectedPolicy.status === 'PUBLISHED' &&
                  user?.employee_id &&
                  !selectedPolicy.acknowledged_by_me && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(selectedPolicy)}
                      style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none', background: '#10b981', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <CheckCircle2 size={15} /> I Have Read and Acknowledge
                    </button>
                  )}
                <button type="button" onClick={() => setSelectedPolicy(null)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Editor Modal */}
      {editorOpen && (
        <div onClick={() => setEditorOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{editingPolicy ? 'Update Company Policy' : 'Create Company Policy'}</h3>
              <button onClick={() => setEditorOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSavePolicy}>
              <div style={{ padding: '1.2rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Policy Title *</label>
                    <input required type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Category *</label>
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      {POLICY_CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Summary</label>
                  <input type="text" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Policy Content (Text Editor)</label>
                  <textarea rows={7} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Write the full policy guidelines here..." style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Effective Date *</label>
                    <input required type="date" value={form.effective_date} onChange={(e) => setForm({ ...form, effective_date: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Attach PDF (Optional)</label>
                    <input type="file" accept=".pdf" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Version Change Notes</label>
                  <input type="text" value={form.change_notes} onChange={(e) => setForm({ ...form, change_notes: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} /> Publish immediately
                  </label>
                  <label style={{ fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <input type="checkbox" checked={form.requires_acknowledgement} onChange={(e) => setForm({ ...form, requires_acknowledgement: e.target.checked })} /> Require employee acknowledgement
                  </label>
                </div>
              </div>
              <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setEditorOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                <button type="submit" disabled={saving} style={{ padding: '0.5rem 1.15rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600 }}>
                  {saving ? 'Saving...' : editingPolicy ? 'Save Version' : 'Save Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Acknowledgements Report Modal */}
      {ackReport && (
        <div onClick={() => setAckReport(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '620px', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0 }}>Acknowledgements — {ackReport.title}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Current Version v{ackReport.current_version} &bull; {ackReport.acknowledged_count} Acknowledged &bull; {ackReport.pending_count} Pending
                </span>
              </div>
              <button onClick={() => setAckReport(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <div style={{ padding: '1.2rem 1.4rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <h4 style={{ margin: '0 0 0.5rem', color: '#d97706', fontSize: '0.88rem' }}>Pending ({ackReport.pending_employees?.length || 0})</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(ackReport.pending_employees || []).map((e) => (
                    <div key={e.id} style={{ fontSize: '0.8rem', padding: '6px 8px', background: '#fef3c7', borderRadius: '6px' }}>
                      <strong>{e.full_name}</strong> ({e.employee_code})
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 style={{ margin: '0 0 0.5rem', color: '#059669', fontSize: '0.88rem' }}>Acknowledged History ({ackReport.acknowledgements?.length || 0})</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(ackReport.acknowledgements || []).map((a) => (
                    <div key={a.id} style={{ fontSize: '0.8rem', padding: '6px 8px', background: '#ecfdf5', borderRadius: '6px' }}>
                      <strong>{a.employee_name}</strong> (v{a.version_number})
                      <div style={{ fontSize: '0.72rem', color: '#047857' }}>{new Date(a.acknowledged_at).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
