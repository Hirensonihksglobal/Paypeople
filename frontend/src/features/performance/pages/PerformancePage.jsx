import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import {
  Award,
  Plus,
  Send,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  X,
  Star,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';

const CYCLE_LABELS = {
  ANNUAL: 'Annual',
  HALF_YEARLY: 'Half-Yearly',
  QUARTERLY: 'Quarterly',
  CUSTOM: 'Custom',
};

const STATUS_BADGES = {
  PENDING: { bg: '#fef3c7', color: '#b45309', label: 'Pending' },
  IN_PROGRESS: { bg: '#eff6ff', color: '#1d4ed8', label: 'Draft Saved' },
  SUBMITTED: { bg: '#f5f3ff', color: '#6d28d9', label: 'Submitted' },
  REVIEWED: { bg: '#e0f2fe', color: '#0369a1', label: 'Manager Reviewed' },
  FINALIZED: { bg: '#ecfdf5', color: '#047857', label: 'Finalized' },
  ARCHIVED: { bg: '#f1f5f9', color: '#475569', label: 'Archived' },
};

export default function PerformancePage() {
  const toast = useToast();
  const user = useSelector((s) => s.auth.user);
  const canManage = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'MANAGER'].includes(user?.role);

  const [assignments, setAssignments] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Review Drawer / Modal
  const [activeReview, setActiveReview] = useState(null);
  const [reviewResponses, setReviewResponses] = useState([]);
  const [selfFields, setSelfFields] = useState({
    self_rating: 4,
    self_achievements: '',
    self_challenges: '',
    training_requirements: '',
  });
  const [mgrFields, setMgrFields] = useState({
    manager_rating: 4,
    manager_comments: '',
  });
  const [saving, setSaving] = useState(false);

  // Assign Modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    template_id: '',
    assignMode: 'employee', // 'employee' | 'department'
    employee_ids: [],
    department_id: '',
    review_cycle: 'ANNUAL',
    review_period_label: 'FY 2026-27',
    period_start: new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10),
    period_end: new Date(new Date().getFullYear(), 11, 31).toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  // Template Modal
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    description: '',
    review_cycle: 'ANNUAL',
    rating_scale_max: 5,
    questionsText: 'What were your key achievements during this review period?\nWhat are your major strengths?\nWhat challenges did you face?\nWhat skills would you like to improve?\nWhat are your goals for the next review period?',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assignRes, tplRes] = await Promise.all([
        api.get('/performance/assignments', { params: statusFilter !== 'ALL' ? { status: statusFilter } : {} }),
        api.get('/performance/templates'),
      ]);
      setAssignments(assignRes.data?.data || []);
      const tpls = tplRes.data?.data || [];
      setTemplates(tpls);
      if (tpls[0] && !assignForm.template_id) {
        setAssignForm((prev) => ({ ...prev, template_id: tpls[0].id }));
      }

      if (canManage) {
        const [empRes, deptRes] = await Promise.all([
          api.get('/employees', { params: { limit: 100 } }).catch(() => null),
          api.get('/employees/departments').catch(() => null),
        ]);
        const empList = Array.isArray(empRes?.data?.data) ? empRes.data.data : [];
        setEmployees(empList);
        setDepartments(deptRes?.data?.data || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to load performance reviews');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canManage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openReviewModal = (item) => {
    setActiveReview(item);
    setReviewResponses(
      (item.responses || []).map((r) => ({
        ...r,
        answer_text: r.answer_text || '',
        self_rating: r.self_rating || 4,
        manager_comment: r.manager_comment || '',
        manager_rating: r.manager_rating || 4,
      }))
    );
    setSelfFields({
      self_rating: item.self_rating || 4,
      self_achievements: item.self_achievements || '',
      self_challenges: item.self_challenges || '',
      training_requirements: item.training_requirements || '',
    });
    setMgrFields({
      manager_rating: item.manager_rating || item.self_rating || 4,
      manager_comments: item.manager_comments || '',
    });
  };

  const handleSaveSelf = async (submit = false) => {
    if (!activeReview) return;
    setSaving(true);
    try {
      await api.put(`/performance/assignments/${activeReview.id}/self`, {
        ...selfFields,
        responses: reviewResponses.map((r) => ({
          question_id: r.question_id,
          answer_text: r.answer_text,
          self_rating: r.question_type === 'RATING' ? Number(r.self_rating) : null,
        })),
        submit,
      });
      toast.success(submit ? 'Self-performance review submitted!' : 'Draft saved!');
      setActiveReview(null);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save self-review');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManager = async ({ finalize = false, archive = false } = {}) => {
    if (!activeReview) return;
    setSaving(true);
    try {
      await api.put(`/performance/assignments/${activeReview.id}/manager`, {
        ...mgrFields,
        responses: reviewResponses.map((r) => ({
          question_id: r.question_id,
          manager_comment: r.manager_comment,
          manager_rating: r.question_type === 'RATING' ? Number(r.manager_rating) : null,
        })),
        finalize,
        archive,
      });
      toast.success(archive ? 'Review archived' : finalize ? 'Performance review finalized!' : 'Manager evaluation saved!');
      setActiveReview(null);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save manager evaluation');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    const lines = templateForm.questionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error('Add at least one review question');
      return;
    }
    try {
      await api.post('/performance/templates', {
        name: templateForm.name,
        description: templateForm.description,
        review_cycle: templateForm.review_cycle,
        rating_scale_max: Number(templateForm.rating_scale_max),
        questions: lines.map((prompt, i) => ({
          id: `q_${i + 1}`,
          prompt,
          type: prompt.toLowerCase().includes('rate') ? 'RATING' : 'TEXT',
          required: true,
        })),
      });
      toast.success('Performance review template created!');
      setTemplateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to create template');
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        template_id: assignForm.template_id,
        review_cycle: assignForm.review_cycle,
        review_period_label: assignForm.review_period_label,
        period_start: assignForm.period_start,
        period_end: assignForm.period_end,
        due_date: assignForm.due_date,
        ...(assignForm.assignMode === 'department'
          ? { department_id: assignForm.department_id }
          : { employee_ids: assignForm.employee_ids }),
      };
      const res = await api.post('/performance/assignments', payload);
      toast.success(`Assigned review to ${res.data?.data?.length || 1} employee(s)!`);
      setAssignOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to assign reviews');
    }
  };

  const pendingCount = assignments.filter((a) => ['PENDING', 'IN_PROGRESS'].includes(a.status)).length;
  const submittedCount = assignments.filter((a) => a.status === 'SUBMITTED').length;
  const overdueCount = assignments.filter((a) => a.is_overdue).length;
  const finalizedCount = assignments.filter((a) => a.status === 'FINALIZED').length;

  const isReviewee = activeReview && activeReview.employee_id === user?.employee_id;
  const canEditSelf = isReviewee && !['FINALIZED', 'ARCHIVED'].includes(activeReview?.status);
  const canEditManager = canManage && !isReviewee && activeReview?.status !== 'ARCHIVED';

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '1.5rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700, color: '#0f172a' }}>Performance Reviews</h1>
          <p style={{ margin: '0.25rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
            Self-assessments, manager evaluations, reusable review templates, and historical appraisal records.
          </p>
        </div>

        {canManage && (
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setTemplateOpen(true)}
              style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.55rem 1rem', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <FileText size={15} /> New Template
            </button>
            <button
              type="button"
              onClick={() => setAssignOpen(true)}
              style={{ background: 'var(--primary, #2357fe)', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.55rem 1.1rem', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={15} /> Assign Review Form
            </button>
          </div>
        )}
      </header>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>PENDING SELF-ASSESSMENT</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#b45309', marginTop: '4px' }}>{pendingCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>SUBMITTED FOR REVIEW</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#6d28d9', marginTop: '4px' }}>{submittedCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>OVERDUE</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#dc2626', marginTop: '4px' }}>{overdueCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>FINALIZED</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#059669', marginTop: '4px' }}>{finalizedCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {['ALL', 'PENDING', 'IN_PROGRESS', 'SUBMITTED', 'REVIEWED', 'FINALIZED', 'OVERDUE'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '999px',
              border: statusFilter === st ? '1px solid var(--primary, #2357fe)' : '1px solid #e2e8f0',
              background: statusFilter === st ? 'var(--primary, #2357fe)' : '#fff',
              color: statusFilter === st ? '#fff' : '#475569',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Assignments Table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '2rem', color: '#64748b' }}>Loading reviews...</div>
        ) : assignments.length === 0 ? (
          <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
            <Award size={32} style={{ opacity: 0.4, marginBottom: '8px' }} />
            <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No performance reviews found</p>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>
              {canManage ? 'Click "Assign Review Form" to start a review cycle.' : 'Assigned self-assessments will appear here.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '0.78rem', color: '#64748b' }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Review Form</th>
                  {canManage && <th style={{ padding: '0.85rem 1rem' }}>Employee</th>}
                  <th style={{ padding: '0.85rem 1rem' }}>Cycle &amp; Period</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Deadline</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Self / Manager Rating</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((item) => {
                  const badge = STATUS_BADGES[item.status] || STATUS_BADGES.PENDING;
                  return (
                    <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>{item.title}</div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{item.template_name}</div>
                      </td>
                      {canManage && (
                        <td style={{ padding: '0.9rem 1rem' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.employee?.full_name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {item.employee?.employee_code} &bull; {item.employee?.department}
                          </div>
                        </td>
                      )}
                      <td style={{ padding: '0.9rem 1rem', fontSize: '0.83rem', color: '#334155' }}>
                        <strong>{item.review_period_label}</strong> ({CYCLE_LABELS[item.review_cycle] || item.review_cycle})
                      </td>
                      <td style={{ padding: '0.9rem 1rem', fontSize: '0.83rem', color: item.is_overdue ? '#dc2626' : '#334155', fontWeight: item.is_overdue ? 700 : 500 }}>
                        {String(item.due_date || '').slice(0, 10)}
                        {item.is_overdue && <span style={{ marginLeft: '6px', fontSize: '0.72rem' }}>(Overdue)</span>}
                      </td>
                      <td style={{ padding: '0.9rem 1rem', fontSize: '0.83rem' }}>
                        Self: <strong>{item.self_rating ?? '—'}</strong> / Mgr: <strong>{item.manager_rating ?? '—'}</strong>
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <span style={{ padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600, background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => openReviewModal(item)}
                          style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: '8px', padding: '0.4rem 0.85rem', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer' }}
                        >
                          {item.employee_id === user?.employee_id && ['PENDING', 'IN_PROGRESS'].includes(item.status)
                            ? 'Fill Self-Review'
                            : 'Open Review'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Fill / Evaluation Modal */}
      {activeReview && (
        <div onClick={() => setActiveReview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ padding: '1.15rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafbfc' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{activeReview.title}</h2>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {activeReview.employee?.full_name} &bull; {activeReview.review_period_label} &bull; Due {String(activeReview.due_date || '').slice(0, 10)}
                </span>
              </div>
              <button onClick={() => setActiveReview(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {reviewResponses.map((resp, idx) => (
                <div key={resp.question_id} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.9rem 1rem', background: '#f8fafc' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#0f172a', marginBottom: '0.5rem' }}>
                    {idx + 1}. {resp.question_text}
                  </div>
                  {resp.question_type === 'RATING' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                      <label style={{ fontSize: '0.8rem', color: '#475569' }}>Self Rating (1–{activeReview.rating_scale_max}):</label>
                      <input
                        type="number"
                        min={1}
                        max={activeReview.rating_scale_max}
                        disabled={!canEditSelf}
                        value={resp.self_rating || 4}
                        onChange={(e) => {
                          const next = [...reviewResponses];
                          next[idx].self_rating = e.target.value;
                          setReviewResponses(next);
                        }}
                        style={{ width: '70px', padding: '0.35rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                      />
                    </div>
                  ) : (
                    <textarea
                      rows={2}
                      disabled={!canEditSelf}
                      value={resp.answer_text}
                      onChange={(e) => {
                        const next = [...reviewResponses];
                        next[idx].answer_text = e.target.value;
                        setReviewResponses(next);
                      }}
                      placeholder="Employee response..."
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit' }}
                    />
                  )}
                  {(canEditManager || resp.manager_comment) && (
                    <div style={{ marginTop: '0.5rem' }}>
                      <input
                        type="text"
                        disabled={!canEditManager}
                        value={resp.manager_comment}
                        onChange={(e) => {
                          const next = [...reviewResponses];
                          next[idx].manager_comment = e.target.value;
                          setReviewResponses(next);
                        }}
                        placeholder="Manager comment on this question..."
                        style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', boxSizing: 'border-box', fontSize: '0.82rem' }}
                      />
                    </div>
                  )}
                </div>
              ))}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Overall Self Rating (1–{activeReview.rating_scale_max})</label>
                  <input type="number" min={1} max={activeReview.rating_scale_max} step="0.5" disabled={!canEditSelf} value={selfFields.self_rating} onChange={(e) => setSelfFields({ ...selfFields, self_rating: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Key Achievements Summary</label>
                  <input type="text" disabled={!canEditSelf} value={selfFields.self_achievements} onChange={(e) => setSelfFields({ ...selfFields, self_achievements: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Challenges Faced</label>
                  <input type="text" disabled={!canEditSelf} value={selfFields.self_challenges} onChange={(e) => setSelfFields({ ...selfFields, self_challenges: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Training / Support Required</label>
                  <input type="text" disabled={!canEditSelf} value={selfFields.training_requirements} onChange={(e) => setSelfFields({ ...selfFields, training_requirements: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              {(canEditManager || activeReview.manager_comments || activeReview.manager_rating) && (
                <div style={{ border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: '12px', padding: '1rem' }}>
                  <h4 style={{ margin: '0 0 0.65rem', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={15} /> Manager Evaluation &amp; Feedback
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Manager Rating</label>
                      <input type="number" min={1} max={activeReview.rating_scale_max} step="0.5" disabled={!canEditManager} value={mgrFields.manager_rating} onChange={(e) => setMgrFields({ ...mgrFields, manager_rating: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #93c5fd', boxSizing: 'border-box' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Overall Manager Comments</label>
                      <textarea rows={2} disabled={!canEditManager} value={mgrFields.manager_comments} onChange={(e) => setMgrFields({ ...mgrFields, manager_comments: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #93c5fd', boxSizing: 'border-box', fontFamily: 'inherit' }} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ padding: '1rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <button onClick={() => setActiveReview(null)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Close</button>
              {canEditSelf && (
                <>
                  <button disabled={saving} onClick={() => handleSaveSelf(false)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 600, cursor: 'pointer' }}>Save Draft</button>
                  <button disabled={saving} onClick={() => handleSaveSelf(true)} style={{ padding: '0.5rem 1.1rem', borderRadius: '8px', border: 'none', background: '#10b981', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Send size={14} /> Submit Self-Review
                  </button>
                </>
              )}
              {canEditManager && (
                <>
                  <button disabled={saving} onClick={() => handleSaveManager({ finalize: false })} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #2357fe', background: '#fff', color: '#2357fe', fontWeight: 600, cursor: 'pointer' }}>Save Feedback</button>
                  <button disabled={saving} onClick={() => handleSaveManager({ finalize: true })} style={{ padding: '0.5rem 1.1rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>Finalize Review</button>
                  <button disabled={saving} onClick={() => handleSaveManager({ archive: true })} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f1f5f9', color: '#334155', fontWeight: 600, cursor: 'pointer' }}>Archive</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignOpen && (
        <div onClick={() => setAssignOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '520px', overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Assign Performance Review</h3>
              <button onClick={() => setAssignOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleAssignSubmit}>
              <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Review Template *</label>
                  <select required value={assignForm.template_id} onChange={(e) => setAssignForm({ ...assignForm, template_id: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <label style={{ fontSize: '0.83rem', cursor: 'pointer' }}>
                    <input type="radio" checked={assignForm.assignMode === 'employee'} onChange={() => setAssignForm({ ...assignForm, assignMode: 'employee' })} /> Individual Employee(s)
                  </label>
                  <label style={{ fontSize: '0.83rem', cursor: 'pointer' }}>
                    <input type="radio" checked={assignForm.assignMode === 'department'} onChange={() => setAssignForm({ ...assignForm, assignMode: 'department' })} /> Entire Department
                  </label>
                </div>
                {assignForm.assignMode === 'department' ? (
                  <select required value={assignForm.department_id} onChange={(e) => setAssignForm({ ...assignForm, department_id: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <option value="">Select Department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                ) : (
                  <select
                    required
                    multiple
                    value={assignForm.employee_ids}
                    onChange={(e) => setAssignForm({ ...assignForm, employee_ids: Array.from(e.target.selectedOptions, (o) => o.value) })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', minHeight: '110px' }}
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.first_name} {emp.last_name} ({emp.employee_code})</option>
                    ))}
                  </select>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Cycle</label>
                    <select value={assignForm.review_cycle} onChange={(e) => setAssignForm({ ...assignForm, review_cycle: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      <option value="ANNUAL">Annual</option>
                      <option value="HALF_YEARLY">Half-Yearly</option>
                      <option value="QUARTERLY">Quarterly</option>
                      <option value="CUSTOM">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Period Label *</label>
                    <input required type="text" value={assignForm.review_period_label} onChange={(e) => setAssignForm({ ...assignForm, review_period_label: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Period Start *</label>
                    <input required type="date" value={assignForm.period_start} onChange={(e) => setAssignForm({ ...assignForm, period_start: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Period End *</label>
                    <input required type="date" value={assignForm.period_end} onChange={(e) => setAssignForm({ ...assignForm, period_end: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Submission Deadline *</label>
                  <input required type="date" value={assignForm.due_date} onChange={(e) => setAssignForm({ ...assignForm, due_date: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>
              <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setAssignOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                <button type="submit" style={{ padding: '0.5rem 1.1rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600 }}>Assign Forms</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Template Modal */}
      {templateOpen && (
        <div onClick={() => setTemplateOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '520px', overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Create Review Template</h3>
              <button onClick={() => setTemplateOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateTemplate}>
              <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>Template Name *</label>
                  <input required type="text" value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Default Cycle</label>
                    <select value={templateForm.review_cycle} onChange={(e) => setTemplateForm({ ...templateForm, review_cycle: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      <option value="ANNUAL">Annual</option>
                      <option value="HALF_YEARLY">Half-Yearly</option>
                      <option value="QUARTERLY">Quarterly</option>
                      <option value="CUSTOM">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Rating Scale (Max)</label>
                    <input type="number" min={3} max={10} value={templateForm.rating_scale_max} onChange={(e) => setTemplateForm({ ...templateForm, rating_scale_max: e.target.value })} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>Questions (one per line)</label>
                  <textarea rows={6} value={templateForm.questionsText} onChange={(e) => setTemplateForm({ ...templateForm, questionsText: e.target.value })} style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit' }} />
                </div>
              </div>
              <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setTemplateOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                <button type="submit" style={{ padding: '0.5rem 1.1rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600 }}>Create Template</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
