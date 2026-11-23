import React, { useState, useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Building2,
  Users,
  Briefcase,
  Layers,
  Coins,
  Clock,
  Calendar,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Power,
  Plus,
  Globe,
  Sparkles,
  Shield,
  Check,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import { setOrganization } from '../../../store/slices/authSlice.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import './OrganizationsPage.scss';

export default function OrganizationsPage() {
  const dispatch = useDispatch();
  const currentOrg = useSelector((state) => state.auth.organization);

  const [organizations, setOrganizations] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Create Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    code: '',
    slug: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: 'HH:mm',
    weekStartDay: 1,
  });

  // Edit Modal State
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    code: '',
    slug: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: 'HH:mm',
    weekStartDay: 1,
    isActive: true,
  });

  // Modules Modal for selected org
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [isModulesModalOpen, setIsModulesModalOpen] = useState(false);
  const [orgModules, setOrgModules] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [orgsRes, regRes] = await Promise.all([
        api.get('/organizations'),
        api.get('/organizations/registry'),
      ]);
      setOrganizations(orgsRes.data.data || []);
      setRegistry(regRes.data.data || []);
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to fetch organizations: ' + (err.response?.data?.error?.message || err.message) });
    } finally {
      setLoading(false);
    }
  }

  // Summary KPIs for Modern Data Presentation
  const kpis = useMemo(() => {
    const totalOrgs = organizations.length;
    const activeOrgs = organizations.filter((o) => o.isActive).length;
    const totalUsers = organizations.reduce((acc, o) => acc + (o._count?.users || 0), 0);
    const totalEmployees = organizations.reduce((acc, o) => acc + (o._count?.employees || 0), 0);
    const activeRate = totalOrgs > 0 ? Math.round((activeOrgs / totalOrgs) * 100) : 100;

    return { totalOrgs, activeOrgs, totalUsers, totalEmployees, activeRate };
  }, [organizations]);

  // Handle Create Organization
  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/organizations', createForm);
      setOrganizations([res.data.data, ...organizations]);
      setIsCreateOpen(false);
      setCreateForm({
        name: '',
        code: '',
        slug: '',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        dateFormat: 'YYYY-MM-DD',
        timeFormat: 'HH:mm',
        weekStartDay: 1,
      });
      setFeedback({ type: 'success', message: `Organization "${res.data.data.name}" provisioned successfully!` });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message });
    } finally {
      setSubmitting(false);
    }
  }

  // Open Edit Modal with selected Org Data
  function openEditModal(org) {
    setEditingOrg(org);
    setEditForm({
      name: org.name || '',
      code: org.code || '',
      slug: org.slug || '',
      currency: org.currency || 'INR',
      timezone: org.timezone || 'Asia/Kolkata',
      dateFormat: org.dateFormat || 'YYYY-MM-DD',
      timeFormat: org.timeFormat || 'HH:mm',
      weekStartDay: org.weekStartDay !== undefined ? org.weekStartDay : 1,
      isActive: org.isActive !== false,
    });
    setIsEditOpen(true);
  }

  // Handle Update Organization
  async function handleUpdate(e) {
    e.preventDefault();
    if (!editingOrg) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/organizations/${editingOrg.id}`, editForm);
      const updated = res.data.data;

      // Update local state list
      setOrganizations((prev) =>
        prev.map((o) => (o.id === updated.id ? { ...o, ...updated, _count: o._count, modules: o.modules } : o))
      );

      // If updating current active org, sync to Redux
      if (currentOrg?.id === updated.id) {
        dispatch(setOrganization(updated));
      }

      setIsEditOpen(false);
      setFeedback({ type: 'success', message: `Organization "${updated.name}" updated successfully!` });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message });
    } finally {
      setSubmitting(false);
    }
  }

  // Handle Toggle Active/Suspended
  async function handleToggleOrgActive(org) {
    try {
      const updated = await api.put(`/organizations/${org.id}`, { isActive: !org.isActive });
      const newStatus = updated.data.data.isActive;
      setOrganizations((prev) =>
        prev.map((o) => (o.id === org.id ? { ...o, isActive: newStatus } : o))
      );
      if (currentOrg?.id === org.id) {
        dispatch(setOrganization({ ...currentOrg, isActive: newStatus }));
      }
      setFeedback({
        type: 'success',
        message: `Organization "${org.name}" is now ${newStatus ? 'Active' : 'Suspended'}.`,
      });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message });
    }
  }

  // Module Governance Modal Handlers
  async function openModulesModal(org) {
    setSelectedOrg(org);
    setIsModulesModalOpen(true);
    try {
      const res = await api.get(`/organizations/${org.id}/modules`);
      setOrgModules(res.data.data.modules || []);
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to fetch org modules: ' + err.message });
    }
  }

  async function handleToggleOrgModuleAvailability(moduleId, isAvailable) {
    if (!selectedOrg) return;
    try {
      const res = await api.put(`/organizations/${selectedOrg.id}/modules/${moduleId}`, {
        isAvailable,
      });

      setOrgModules((prev) =>
        prev.map((m) => (m.moduleId === moduleId ? { ...m, isAvailable: res.data.data.isAvailable } : m))
      );
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  if (loading) {
    return (
      <div className="organizations-page organizations-page--loading">
        <div className="neu-spinner" />
        <p>Loading organizations...</p>
      </div>
    );
  }

  return (
    <div className="organizations-page">
      {/* ── Page Header ── */}
      <div className="organizations-page__header flex-between">
        <div>
          <div className="org-breadcrumb">
            <Shield size={14} className="org-breadcrumb__icon" />
            <span>System Administration</span>
            <span className="org-breadcrumb__sep">/</span>
            <span className="org-breadcrumb__current">Tenant Organizations</span>
          </div>
          <h1 className="organizations-page__title">Platform Organizations</h1>
          <p className="organizations-page__subtitle">
            System Admin management: Configure organization details, govern module availability, provision isolated tenants, and oversee platform workforce metrics.
          </p>
        </div>
        <NeuButton variant="primary" onClick={() => setIsCreateOpen(true)} className="org-create-btn">
          <Plus size={16} strokeWidth={2.4} />
          <span>Provision Organization</span>
        </NeuButton>
      </div>

      {feedback && (
        <div className={`organizations-page__alert organizations-page__alert--${feedback.type}`}>
          <div className="org-alert-content">
            {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} aria-label="Dismiss alert">×</button>
        </div>
      )}

      {/* ── Executive Metrics KPI Bar (Modern Numbers & Color Chips) ── */}
      <div className="org-kpi-grid">
        <div className="org-kpi-card org-kpi-card--primary">
          <div className="org-kpi-icon-wrap org-kpi-icon-wrap--purple">
            <Building2 size={22} />
          </div>
          <div className="org-kpi-info">
            <span className="org-kpi-label">Organizations</span>
            <div className="org-kpi-value-row">
              <span className="org-kpi-value">{kpis.totalOrgs}</span>
              <span className="org-kpi-chip org-kpi-chip--emerald">
                {kpis.activeOrgs} Active
              </span>
            </div>
            <span className="org-kpi-sub">Total provisioned tenants</span>
          </div>
        </div>

        <div className="org-kpi-card org-kpi-card--employees">
          <div className="org-kpi-icon-wrap org-kpi-icon-wrap--emerald">
            <Briefcase size={22} />
          </div>
          <div className="org-kpi-info">
            <span className="org-kpi-label">Total Workforce</span>
            <div className="org-kpi-value-row">
              <span className="org-kpi-value org-kpi-value--emerald">{kpis.totalEmployees}</span>
              <span className="org-kpi-chip org-kpi-chip--teal">Personnel</span>
            </div>
            <span className="org-kpi-sub">Across all organizations</span>
          </div>
        </div>

        <div className="org-kpi-card org-kpi-card--users">
          <div className="org-kpi-icon-wrap org-kpi-icon-wrap--blue">
            <Users size={22} />
          </div>
          <div className="org-kpi-info">
            <span className="org-kpi-label">System Users</span>
            <div className="org-kpi-value-row">
              <span className="org-kpi-value org-kpi-value--blue">{kpis.totalUsers}</span>
              <span className="org-kpi-chip org-kpi-chip--indigo">Accounts</span>
            </div>
            <span className="org-kpi-sub">Role-based login accounts</span>
          </div>
        </div>

        <div className="org-kpi-card org-kpi-card--rate">
          <div className="org-kpi-icon-wrap org-kpi-icon-wrap--amber">
            <Sparkles size={22} />
          </div>
          <div className="org-kpi-info">
            <span className="org-kpi-label">Tenant Health</span>
            <div className="org-kpi-value-row">
              <span className="org-kpi-value org-kpi-value--amber">{kpis.activeRate}%</span>
              <span className="org-kpi-chip org-kpi-chip--emerald">Operational</span>
            </div>
            <span className="org-kpi-sub">Active tenant ratio</span>
          </div>
        </div>
      </div>

      {/* ── Organization Cards Grid (Modern Numbers & Color-Coded Layout) ── */}
      <div className="organizations-grid">
        {organizations.map((org) => {
          const activeModulesCount = org.modules?.filter((m) => m.isEnabled).length || 0;
          const isCurrentActive = currentOrg?.id === org.id;

          return (
            <NeuCard key={org.id} hover className={`org-card ${isCurrentActive ? 'org-card--current' : ''}`}>
              {/* Header */}
              <div className="org-card__header">
                <div className="org-card__identity">
                  <div className="org-avatar-badge">
                    <span>{org.name?.charAt(0)?.toUpperCase() || 'O'}</span>
                  </div>
                  <div className="org-card__titles">
                    <div className="org-card__code-row">
                      <span className="org-card__code-pill" title="Organization Tenant Code">
                        {org.code}
                      </span>
                      {isCurrentActive && (
                        <span className="org-active-session-chip">Current Session</span>
                      )}
                      <span
                        className={`org-status-pill ${
                          org.isActive ? 'org-status-pill--active' : 'org-status-pill--suspended'
                        }`}
                      >
                        <span className="org-status-dot" />
                        {org.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <h3 className="org-card__name">{org.name}</h3>
                    <div className="org-card__slug-row">
                      <Globe size={13} className="org-card__slug-icon" />
                      <span className="org-card__slug">/{org.slug}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="org-edit-quick-btn"
                  onClick={() => openEditModal(org)}
                  title="Edit Organization Details"
                  aria-label="Edit Organization Details"
                >
                  <Edit3 size={15} />
                </button>
              </div>

              {/* Modern Numbers & Dual-Tone Colored Stat Tiles */}
              <div className="org-card__metrics-grid">
                <div className="org-metric-tile org-metric-tile--users">
                  <div className="org-metric-tile__top">
                    <span className="org-metric-tile__label">Users</span>
                    <Users size={15} className="org-metric-tile__icon" />
                  </div>
                  <span className="org-metric-tile__number">{org._count?.users || 0}</span>
                  <span className="org-metric-tile__sub">Active logins</span>
                </div>

                <div className="org-metric-tile org-metric-tile--employees">
                  <div className="org-metric-tile__top">
                    <span className="org-metric-tile__label">Employees</span>
                    <Briefcase size={15} className="org-metric-tile__icon" />
                  </div>
                  <span className="org-metric-tile__number">{org._count?.employees || 0}</span>
                  <span className="org-metric-tile__sub">On payroll</span>
                </div>

                <div className="org-metric-tile org-metric-tile--modules">
                  <div className="org-metric-tile__top">
                    <span className="org-metric-tile__label">Modules</span>
                    <Layers size={15} className="org-metric-tile__icon" />
                  </div>
                  <span className="org-metric-tile__number">{activeModulesCount}</span>
                  <span className="org-metric-tile__sub">Features on</span>
                </div>

                <div className="org-metric-tile org-metric-tile--currency">
                  <div className="org-metric-tile__top">
                    <span className="org-metric-tile__label">Currency</span>
                    <Coins size={15} className="org-metric-tile__icon" />
                  </div>
                  <span className="org-metric-tile__number">{org.currency || 'INR'}</span>
                  <span className="org-metric-tile__sub">Base ledger</span>
                </div>
              </div>

              {/* Metadata Details & Settings Strip */}
              <div className="org-card__meta-strip">
                <div className="org-meta-pill" title="System Timezone">
                  <Clock size={13} />
                  <span>{org.timezone || 'Asia/Kolkata'}</span>
                </div>
                <div className="org-meta-pill" title="Default Date Format">
                  <Calendar size={13} />
                  <span>{org.dateFormat || 'YYYY-MM-DD'}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="org-card__footer">
                <button
                  type="button"
                  className="org-action-btn org-action-btn--edit"
                  onClick={() => openEditModal(org)}
                >
                  <Edit3 size={14} />
                  <span>Edit Details</span>
                </button>

                <button
                  type="button"
                  className="org-action-btn org-action-btn--modules"
                  onClick={() => openModulesModal(org)}
                >
                  <Sliders size={14} />
                  <span>Modules</span>
                </button>

                <button
                  type="button"
                  className={`org-action-btn ${
                    org.isActive ? 'org-action-btn--deactivate' : 'org-action-btn--activate'
                  }`}
                  onClick={() => handleToggleOrgActive(org)}
                >
                  <Power size={14} />
                  <span>{org.isActive ? 'Suspend' : 'Activate'}</span>
                </button>
              </div>
            </NeuCard>
          );
        })}
      </div>

      {/* ─── EDIT ORGANIZATION MODAL ─── */}
      <NeuModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={`Edit Organization: ${editingOrg?.name || ''}`}
        subtitle="Update organization name, code, slug, currency, timezone, date formats, and tenant status."
        maxWidth="680px"
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setIsEditOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton variant="primary" onClick={handleUpdate} disabled={submitting}>
              {submitting ? 'Saving Changes...' : 'Save Organization'}
            </NeuButton>
          </>
        }
      >
        <form onSubmit={handleUpdate} className="modal-form-stack">
          <NeuInput
            label="Organization Full Name"
            placeholder="e.g. Paypeople Global Corp"
            required
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
          />

          <div className="form-row-2">
            <NeuInput
              label="Organization Code"
              placeholder="e.g. ORG-DEFAULT"
              required
              value={editForm.code}
              onChange={(e) => setEditForm({ ...editForm, code: e.target.value.toUpperCase() })}
            />
            <NeuInput
              label="URL Slug"
              placeholder="e.g. paypeople-global"
              required
              value={editForm.slug}
              onChange={(e) => setEditForm({ ...editForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
            />
          </div>

          <div className="form-row-2">
            <NeuSelect
              label="Base Currency"
              value={editForm.currency}
              onChange={(e) => setEditForm({ ...editForm, currency: e.target.value })}
              options={[
                { value: 'INR', label: 'INR (₹) — Indian Rupee' },
                { value: 'USD', label: 'USD ($) — US Dollar' },
                { value: 'EUR', label: 'EUR (€) — Euro' },
                { value: 'GBP', label: 'GBP (£) — British Pound' },
                { value: 'CAD', label: 'CAD ($) — Canadian Dollar' },
                { value: 'AED', label: 'AED (د.إ) — UAE Dirham' },
                { value: 'SGD', label: 'SGD ($) — Singapore Dollar' },
                { value: 'AUD', label: 'AUD ($) — Australian Dollar' },
              ]}
            />
            <NeuSelect
              label="Timezone"
              value={editForm.timezone}
              onChange={(e) => setEditForm({ ...editForm, timezone: e.target.value })}
              options={[
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST +5:30)' },
                { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
                { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
                { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT)' },
                { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
                { value: 'Asia/Dubai', label: 'Asia/Dubai (GST +4:00)' },
                { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT +8:00)' },
              ]}
            />
          </div>

          <div className="form-row-2">
            <NeuSelect
              label="Date Display Format"
              value={editForm.dateFormat}
              onChange={(e) => setEditForm({ ...editForm, dateFormat: e.target.value })}
              options={[
                { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (31/12/2026)' },
                { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-31)' },
                { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/31/2026)' },
                { value: 'DD-MMM-YYYY', label: 'DD-MMM-YYYY (31-Dec-2026)' },
              ]}
            />
            <NeuSelect
              label="Time Display Format"
              value={editForm.timeFormat}
              onChange={(e) => setEditForm({ ...editForm, timeFormat: e.target.value })}
              options={[
                { value: 'HH:mm', label: '24-Hour (14:30)' },
                { value: 'hh:mm A', label: '12-Hour (02:30 PM)' },
              ]}
            />
          </div>

          <div className="form-row-2">
            <NeuSelect
              label="Week Start Day"
              value={String(editForm.weekStartDay)}
              onChange={(e) => setEditForm({ ...editForm, weekStartDay: parseInt(e.target.value, 10) })}
              options={[
                { value: '1', label: 'Monday' },
                { value: '0', label: 'Sunday' },
                { value: '6', label: 'Saturday' },
              ]}
            />
            <div className="org-modal-status-toggle">
              <label className="neu-input__label">Organization Status</label>
              <NeuToggle
                checked={editForm.isActive}
                onChange={(val) => setEditForm({ ...editForm, isActive: val })}
                label={editForm.isActive ? 'Active Tenant' : 'Suspended Tenant'}
              />
            </div>
          </div>
        </form>
      </NeuModal>

      {/* ─── CREATE ORGANIZATION MODAL ─── */}
      <NeuModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Provision New Organization Tenant"
        subtitle="Provision an isolated multi-tenant organization with its own module suite, workforce, and payroll."
        maxWidth="680px"
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton variant="primary" onClick={handleCreate} disabled={submitting}>
              {submitting ? 'Provisioning...' : 'Provision Organization'}
            </NeuButton>
          </>
        }
      >
        <form onSubmit={handleCreate} className="modal-form-stack">
          <NeuInput
            label="Organization Full Name"
            placeholder="e.g. Apex Global Technologies"
            required
            value={createForm.name}
            onChange={(e) => {
              const name = e.target.value;
              const autoSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
              const autoCode = 'ORG-' + name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
              setCreateForm({
                ...createForm,
                name,
                slug: createForm.slug ? createForm.slug : autoSlug,
                code: createForm.code ? createForm.code : autoCode,
              });
            }}
          />

          <div className="form-row-2">
            <NeuInput
              label="Organization Code"
              placeholder="e.g. ORG-APEX"
              required
              value={createForm.code}
              onChange={(e) => setCreateForm({ ...createForm, code: e.target.value.toUpperCase() })}
            />
            <NeuInput
              label="URL Slug"
              placeholder="e.g. apex-global"
              required
              value={createForm.slug}
              onChange={(e) => setCreateForm({ ...createForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
            />
          </div>

          <div className="form-row-2">
            <NeuSelect
              label="Base Currency"
              value={createForm.currency}
              onChange={(e) => setCreateForm({ ...createForm, currency: e.target.value })}
              options={[
                { value: 'INR', label: 'INR (₹) — Indian Rupee' },
                { value: 'USD', label: 'USD ($) — US Dollar' },
                { value: 'EUR', label: 'EUR (€) — Euro' },
                { value: 'GBP', label: 'GBP (£) — British Pound' },
                { value: 'CAD', label: 'CAD ($) — Canadian Dollar' },
                { value: 'AED', label: 'AED (د.إ) — UAE Dirham' },
                { value: 'SGD', label: 'SGD ($) — Singapore Dollar' },
                { value: 'AUD', label: 'AUD ($) — Australian Dollar' },
              ]}
            />
            <NeuSelect
              label="Timezone"
              value={createForm.timezone}
              onChange={(e) => setCreateForm({ ...createForm, timezone: e.target.value })}
              options={[
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST +5:30)' },
                { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
                { value: 'America/New_York', label: 'America/New_York (EST)' },
                { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST)' },
                { value: 'Europe/London', label: 'Europe/London (GMT)' },
                { value: 'Asia/Dubai', label: 'Asia/Dubai (GST +4:00)' },
                { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT +8:00)' },
              ]}
            />
          </div>
        </form>
      </NeuModal>

      {/* ─── MODULE GOVERNANCE MODAL ─── */}
      <NeuModal
        isOpen={isModulesModalOpen}
        onClose={() => setIsModulesModalOpen(false)}
        title={`Module Governance — ${selectedOrg?.name || ''}`}
        subtitle="System Admin controls which modules are unlocked/available for this organization."
        maxWidth="680px"
        footer={
          <NeuButton variant="primary" onClick={() => setIsModulesModalOpen(false)}>
            Done
          </NeuButton>
        }
      >
        <div className="org-modules-list">
          {registry.map((mod) => {
            const m = orgModules.find((om) => om.moduleId === mod.id);
            const isAvailable = m?.isAvailable !== false;

            return (
              <div key={mod.id} className="org-module-row">
                <div className="org-module-row__info">
                  <div className="org-module-row__title-row">
                    <h5>{mod.name}</h5>
                    <NeuBadge variant={isAvailable ? 'success' : 'warning'} size="sm">
                      {isAvailable ? 'Available' : 'Locked'}
                    </NeuBadge>
                  </div>
                  <p>{mod.description}</p>
                </div>
                {mod.isCore ? (
                  <NeuBadge variant="info" size="sm">
                    Core Required
                  </NeuBadge>
                ) : (
                  <NeuToggle
                    checked={isAvailable}
                    onChange={(val) => handleToggleOrgModuleAvailability(mod.id, val)}
                    label={isAvailable ? 'Available' : 'Locked'}
                  />
                )}
              </div>
            );
          })}
        </div>
      </NeuModal>
    </div>
  );
}
