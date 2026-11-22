import React, { useState, useEffect } from 'react';
import { api } from '../../../lib/api.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import './OrganizationsPage.scss';

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    code: '',
    slug: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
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
      setFeedback({ type: 'error', message: 'Failed to fetch organizations: ' + err.message });
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      const res = await api.post('/organizations', createForm);
      setOrganizations([res.data.data, ...organizations]);
      setIsCreateOpen(false);
      setCreateForm({ name: '', code: '', slug: '', currency: 'INR', timezone: 'Asia/Kolkata' });
      setFeedback({ type: 'success', message: `Organization ${res.data.data.name} created successfully!` });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message });
    }
  }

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

  async function handleToggleOrgActive(org) {
    try {
      const updated = await api.put(`/organizations/${org.id}`, { isActive: !org.isActive });
      setOrganizations((prev) =>
        prev.map((o) => (o.id === org.id ? { ...o, isActive: updated.data.data.isActive } : o))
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
      <div className="organizations-page__header flex-between">
        <div>
          <h1 className="organizations-page__title">Platform Organizations</h1>
          <p className="organizations-page__subtitle">
            System Admin management: Create tenants, govern module availability, and configure platform settings.
          </p>
        </div>
        <NeuButton variant="primary" onClick={() => setIsCreateOpen(true)}>
          + Create Organization
        </NeuButton>
      </div>

      {feedback && (
        <div className={`organizations-page__alert organizations-page__alert--${feedback.type}`}>
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)}>×</button>
        </div>
      )}

      {/* Organizations Table / Cards */}
      <div className="organizations-grid">
        {organizations.map((org) => {
          const activeModulesCount = org.modules?.filter((m) => m.isEnabled).length || 0;

          return (
            <NeuCard key={org.id} hover className="org-card">
              <div className="org-card__header">
                <div>
                  <div className="org-card__code-row">
                    <span className="org-card__code">{org.code}</span>
                    <NeuBadge variant={org.isActive ? 'success' : 'danger'} size="sm">
                      {org.isActive ? 'Active' : 'Suspended'}
                    </NeuBadge>
                  </div>
                  <h3 className="org-card__name">{org.name}</h3>
                </div>
              </div>

              <div className="org-card__stats">
                <div className="org-stat">
                  <span className="org-stat__label">Users</span>
                  <span className="org-stat__value">{org._count?.users || 0}</span>
                </div>
                <div className="org-stat">
                  <span className="org-stat__label">Employees</span>
                  <span className="org-stat__value">{org._count?.employees || 0}</span>
                </div>
                <div className="org-stat">
                  <span className="org-stat__label">Active Modules</span>
                  <span className="org-stat__value">{activeModulesCount}</span>
                </div>
                <div className="org-stat">
                  <span className="org-stat__label">Currency</span>
                  <span className="org-stat__value">{org.currency}</span>
                </div>
              </div>

              <div className="org-card__footer">
                <NeuButton variant="secondary" size="sm" onClick={() => openModulesModal(org)}>
                  Module Governance
                </NeuButton>
                <NeuButton
                  variant={org.isActive ? 'danger' : 'secondary'}
                  size="sm"
                  onClick={() => handleToggleOrgActive(org)}
                >
                  {org.isActive ? 'Deactivate' : 'Activate'}
                </NeuButton>
              </div>
            </NeuCard>
          );
        })}
      </div>

      {/* ─── CREATE ORGANIZATION MODAL ─── */}
      <NeuModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New Organization Tenant"
        subtitle="Provision an isolated multi-tenant organization with its own module suite and employees."
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton variant="primary" onClick={handleCreate}>
              Provision Organization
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
              onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
            />
            <NeuInput
              label="URL Slug"
              placeholder="e.g. apex-global"
              required
              value={createForm.slug}
              onChange={(e) => setCreateForm({ ...createForm, slug: e.target.value })}
            />
          </div>
          <div className="form-row-2">
            <NeuSelect
              label="Currency"
              value={createForm.currency}
              onChange={(e) => setCreateForm({ ...createForm, currency: e.target.value })}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
                { value: 'CAD', label: 'CAD ($)' },
                { value: 'AED', label: 'AED (د.إ)' },
              ]}
            />
            <NeuSelect
              label="Timezone"
              value={createForm.timezone}
              onChange={(e) => setCreateForm({ ...createForm, timezone: e.target.value })}
              options={[
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata' },
                { value: 'UTC', label: 'UTC' },
                { value: 'America/New_York', label: 'America/New_York' },
                { value: 'America/Los_Angeles', label: 'America/Los_Angeles' },
                { value: 'Europe/London', label: 'Europe/London' },
                { value: 'Asia/Dubai', label: 'Asia/Dubai' },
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
