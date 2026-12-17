import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Upload,
  Download,
  History,
  Archive,
  RotateCcw,
  Lock,
  Plus,
  X,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { useModules } from '../../../hooks/useModules.js';

const DOCUMENT_CATEGORIES = [
  { value: 'EMPLOYMENT_CONTRACT', label: 'Employment Contract' },
  { value: 'SIGNED_CONTRACT', label: 'Signed Employment Contract' },
  { value: 'OFFER_LETTER', label: 'Offer Letter' },
  { value: 'APPOINTMENT_LETTER', label: 'Appointment Letter' },
  { value: 'IDENTITY_DOCUMENT', label: 'Identity Document (PAN/Aadhaar/Passport)' },
  { value: 'EDUCATIONAL_CERTIFICATE', label: 'Educational Certificate' },
  { value: 'EXPERIENCE_LETTER', label: 'Experience Letter' },
  { value: 'OTHER', label: 'Other Joining Document' },
];

function formatFileSize(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function EmployeeDocumentsTab({ employeeId, isAdminOrHr }) {
  const toast = useToast();
  const { isHrmsEnabled } = useModules();
  const uploadEnabled = isHrmsEnabled('employeeDocumentUploadEnabled');

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [includeArchived, setIncludeArchived] = useState(false);

  // Upload / Replace modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replaceDoc, setReplaceDoc] = useState(null);
  const [historyDoc, setHistoryDoc] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'EMPLOYMENT_CONTRACT',
    description: '',
    isConfidential: false,
    employeeVisible: true,
    notes: '',
    file: null,
  });

  const loadDocuments = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      const res = await api.get('/documents', {
        params: {
          employee_id: employeeId,
          include_archived: isAdminOrHr && includeArchived ? 'true' : 'false',
        },
      });
      setDocuments(res.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [employeeId, includeArchived, isAdminOrHr]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleOpenUpload = (docToReplace = null) => {
    setReplaceDoc(docToReplace);
    setForm({
      title: docToReplace ? docToReplace.title : '',
      category: docToReplace ? docToReplace.category : 'EMPLOYMENT_CONTRACT',
      description: docToReplace ? docToReplace.description : '',
      isConfidential: docToReplace ? docToReplace.is_confidential : false,
      employeeVisible: docToReplace ? docToReplace.employee_visible : true,
      notes: '',
      file: null,
    });
    setUploadOpen(true);
  };

  const handleSubmitUpload = async (e) => {
    e.preventDefault();
    if (!form.file) {
      toast.error('Please select a file (PDF, DOC, DOCX, PNG, JPG, WEBP)');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('file', form.file);
      if (replaceDoc) {
        if (form.notes) fd.append('notes', form.notes);
        await api.post(`/documents/${replaceDoc.id}/versions`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('New document version uploaded!');
      } else {
        fd.append('employee_id', employeeId);
        fd.append('title', form.title || form.file.name);
        fd.append('category', form.category);
        if (form.description) fd.append('description', form.description);
        fd.append('is_confidential', String(form.isConfidential));
        fd.append('employee_visible', String(!form.isConfidential && form.employeeVisible));
        if (form.notes) fd.append('notes', form.notes);

        await api.post('/documents', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('Document uploaded securely!');
      }
      setUploadOpen(false);
      await loadDocuments();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Document upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (doc, versionNumber = null) => {
    try {
      const url = versionNumber
        ? `/documents/${doc.id}/download?version=${versionNumber}`
        : `/documents/${doc.id}/download`;
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      const versionObj = versionNumber
        ? doc.versions?.find((v) => v.version_number === versionNumber)
        : doc.latest_version;
      link.setAttribute('download', versionObj?.original_name || `${doc.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download document');
    }
  };

  const handleToggleArchive = async (doc) => {
    try {
      await api.patch(`/documents/${doc.id}/archive`, { archived: !doc.is_archived });
      toast.success(doc.is_archived ? 'Document restored' : 'Document archived');
      await loadDocuments();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to update archive status');
    }
  };

  return (
    <div className="emp-profile__card" style={{ marginTop: '20px' }}>
      <div
        className="emp-profile__card-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}
      >
        <div>
          <h3 className="emp-profile__card-title">Contracts &amp; Joining Documents</h3>
          <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#64748b' }}>
            Securely stored employment contracts, offer/appointment letters, identity proofs, and certificates with version history.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {isAdminOrHr && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              Show Archived
            </label>
          )}
          {isAdminOrHr && uploadEnabled && (
            <button
              type="button"
              className="emp-profile__doc-action-btn"
              style={{ background: '#2357fe', color: '#fff', borderColor: '#2357fe', fontWeight: 600 }}
              onClick={() => handleOpenUpload(null)}
            >
              <Plus size={14} />
              <span>Upload Document</span>
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: '16px 20px' }}>
        {loading ? (
          <p style={{ color: '#64748b', fontSize: '13.5px' }}>Loading documents...</p>
        ) : documents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748b' }}>
            <FileText size={30} style={{ opacity: 0.45, marginBottom: '8px' }} />
            <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No documents uploaded yet</p>
            <p style={{ margin: '4px 0 0', fontSize: '12.5px' }}>
              {isAdminOrHr
                ? 'Upload signed contracts, offer letters, ID proofs, or certificates.'
                : 'Your employment contracts and joining documents will appear here once uploaded by HR.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {documents.map((doc) => {
              const catLabel =
                DOCUMENT_CATEGORIES.find((c) => c.value === doc.category)?.label || doc.category;
              const lv = doc.latest_version;

              return (
                <div
                  key={doc.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    background: doc.is_archived ? '#f8fafc' : '#ffffff',
                    opacity: doc.is_archived ? 0.78 : 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        background: '#eff6ff',
                        color: '#2357fe',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <FileText size={19} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px', color: '#0f172a' }}>{doc.title}</strong>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: '#f1f5f9',
                            color: '#334155',
                          }}
                        >
                          {catLabel}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: '#ecfdf5',
                            color: '#047857',
                          }}
                        >
                          v{doc.current_version}
                        </span>
                        {doc.is_confidential && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: '#fef2f2',
                              color: '#b91c1c',
                            }}
                          >
                            <Lock size={10} /> HR Confidential
                          </span>
                        )}
                        {doc.is_archived && (
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: '#e2e8f0',
                              color: '#475569',
                            }}
                          >
                            Archived
                          </span>
                        )}
                      </div>
                      {doc.description && (
                        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#475569' }}>
                          {doc.description}
                        </p>
                      )}
                      {lv && (
                        <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#64748b' }}>
                          {lv.original_name} ({formatFileSize(lv.file_size)}) &bull; Uploaded{' '}
                          {new Date(lv.uploaded_at).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          by {lv.uploaded_by_name || 'HR'}
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="emp-profile__doc-action-btn"
                      onClick={() => handleDownload(doc)}
                      title="Download latest version"
                    >
                      <Download size={14} />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      className="emp-profile__doc-action-btn"
                      onClick={() => setHistoryDoc(doc)}
                      title="View version history"
                    >
                      <History size={14} />
                      <span>Versions ({doc.versions?.length || 1})</span>
                    </button>
                    {isAdminOrHr && uploadEnabled && !doc.is_archived && (
                      <button
                        type="button"
                        className="emp-profile__doc-action-btn"
                        onClick={() => handleOpenUpload(doc)}
                        title="Upload replacement version"
                      >
                        <RefreshCw size={14} />
                        <span>Replace</span>
                      </button>
                    )}
                    {isAdminOrHr && (
                      <button
                        type="button"
                        className="emp-profile__doc-action-btn"
                        onClick={() => handleToggleArchive(doc)}
                      >
                        {doc.is_archived ? <RotateCcw size={14} /> : <Archive size={14} />}
                        <span>{doc.is_archived ? 'Restore' : 'Archive'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload / Replace Modal */}
      {uploadOpen && (
        <div className="emp-modal-backdrop" onClick={() => setUploadOpen(false)}>
          <div className="emp-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <div className="emp-modal__header">
              <div className="emp-modal__header-title">
                <Upload size={18} color="#2357fe" />
                <h2>{replaceDoc ? `Upload New Version — ${replaceDoc.title}` : 'Upload Employee Document'}</h2>
              </div>
              <button className="emp-modal__close-btn" onClick={() => setUploadOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitUpload}>
              <div className="emp-modal__body" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {!replaceDoc && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                        Document Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        placeholder="e.g. Signed Employment Agreement 2026"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                        Category *
                      </label>
                      <select
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                      >
                        {DOCUMENT_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                        Description
                      </label>
                      <input
                        type="text"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        placeholder="Optional summary or remarks"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={form.isConfidential}
                          onChange={(e) => setForm({ ...form, isConfidential: e.target.checked })}
                        />
                        HR Confidential (hide from employee)
                      </label>
                      {!form.isConfidential && (
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={form.employeeVisible}
                            onChange={(e) => setForm({ ...form, employeeVisible: e.target.checked })}
                          />
                          Allow Employee Download
                        </label>
                      )}
                    </div>
                  </>
                )}
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                    Select File (PDF, DOC, DOCX, PNG, JPG, WEBP — max 10 MB) *
                  </label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                    Version Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="e.g. Signed copy countersigned by HR"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div className="emp-modal__footer" style={{ padding: '14px 20px', display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #f1f5f9' }}>
                <button type="button" className="emp-modal__cancel-btn" onClick={() => setUploadOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="emp-modal__save-btn" disabled={submitting}>
                  {submitting ? 'Uploading...' : replaceDoc ? 'Upload New Version' : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyDoc && (
        <div className="emp-modal-backdrop" onClick={() => setHistoryDoc(null)}>
          <div className="emp-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="emp-modal__header">
              <div className="emp-modal__header-title">
                <History size={18} color="#2357fe" />
                <h2>Version History — {historyDoc.title}</h2>
              </div>
              <button className="emp-modal__close-btn" onClick={() => setHistoryDoc(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '60vh', overflowY: 'auto' }}>
              {(historyDoc.versions || []).map((v) => (
                <div
                  key={v.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                      Version {v.version_number} &bull; {v.original_name}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                      {formatFileSize(v.file_size)} &bull; {new Date(v.uploaded_at).toLocaleString()} by {v.uploaded_by_name || 'HR'}
                    </div>
                    {v.notes && <div style={{ fontSize: '12px', color: '#334155', marginTop: '3px' }}>{v.notes}</div>}
                  </div>
                  <button
                    type="button"
                    className="emp-profile__doc-action-btn"
                    onClick={() => handleDownload(historyDoc, v.version_number)}
                  >
                    <Download size={13} />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
