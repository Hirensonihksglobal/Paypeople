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
  Landmark,
  FileText,
  Save,
} from 'lucide-react';
import { api } from '../../../lib/api.js';
import { setOrganization } from '../../../store/slices/authSlice.js';
import { queryClient } from '../../../lib/query-client.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import './OrganizationsPage.scss';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹) — Indian Rupee' },
  { value: 'USD', label: 'USD ($) — US Dollar' },
  { value: 'EUR', label: 'EUR (€) — Euro' },
  { value: 'GBP', label: 'GBP (£) — British Pound' },
  { value: 'CAD', label: 'CAD ($) — Canadian Dollar' },
  { value: 'AED', label: 'AED (د.إ) — UAE Dirham' },
  { value: 'SGD', label: 'SGD ($) — Singapore Dollar' },
  { value: 'AUD', label: 'AUD ($) — Australian Dollar' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST +5:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST +4:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT +8:00)' },
];

const MONTH_OPTIONS = [
  { value: '1', label: 'January (Jan – Dec)' },
  { value: '4', label: 'April (Apr – Mar / India FY)' },
  { value: '7', label: 'July (Jul – Jun)' },
  { value: '10', label: 'October (Oct – Sep)' },
];

const WEEKDAYS = [
  { id: 1, short: 'Mon' },
  { id: 2, short: 'Tue' },
  { id: 3, short: 'Wed' },
  { id: 4, short: 'Thu' },
  { id: 5, short: 'Fri' },
  { id: 6, short: 'Sat' },
  { id: 0, short: 'Sun' },
];

function mapOrgToProfileForm(org = {}) {
  return {
    name: org.name || '',
    legalName: org.legalName || org.legal_name || '',
    code: org.code || '',
    slug: org.slug || '',
    logoUrl: org.logoUrl || org.logo_url || '',
    email: org.email || '',
    phone: org.phone || '',
    website: org.website || '',
    registeredAddress: org.registeredAddress || org.registered_address || '',
    officeAddress: org.officeAddress || org.office_address || '',
    gstin: org.gstin || '',
    panNumber: org.panNumber || org.pan_number || '',
    tanNumber: org.tanNumber || org.tan_number || '',
    cinNumber: org.cinNumber || org.cin_number || '',
    bankName: org.bankName || org.bank_name || '',
    bankAccountNumber: org.bankAccountNumber || org.bank_account_number || '',
    bankIfscCode: org.bankIfscCode || org.bank_ifsc_code || '',
    bankBranch: org.bankBranch || org.bank_branch || '',
    currency: org.currency || 'INR',
    timezone: org.timezone || 'Asia/Kolkata',
    dateFormat: org.dateFormat || 'YYYY-MM-DD',
    timeFormat: org.timeFormat || 'HH:mm',
    weekStartDay: org.weekStartDay !== undefined ? org.weekStartDay : 1,
    financialYearStartMonth: org.financialYearStartMonth ?? org.financial_year_start_month ?? 4,
    workingDays: Array.isArray(org.workingDays || org.working_days) ? (org.workingDays || org.working_days) : [1, 2, 3, 4, 5],
  };
}

export default function OrganizationsPage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const currentOrg = useSelector((state) => state.auth.organization);

  const isSuperAdmin = user?.role === 'SYSTEM_ADMIN' || user?.role === 'ADMIN';
  const [activeTab, setActiveTab] = useState(isSuperAdmin ? 'platform' : 'profile');

  // Current Organisation Profile Form State
  const [currentOrgDetails, setCurrentOrgDetails] = useState(null);
  const [profileForm, setProfileForm] = useState(() => mapOrgToProfileForm(currentOrg || {}));
  const [savingProfile, setSavingProfile] = useState(false);

  // Super Admin Tenant Directory State
  const [organizations, setOrganizations] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Create Modal State (Super Admin)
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

  // Edit Modal State (Super Admin)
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
    subscriptionPlan: 'PRO',
    subscriptionStatus: 'ACTIVE',
    maxEmployees: 500,
  });

  // Modules Modal for selected org
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [isModulesModalOpen, setIsModulesModalOpen] = useState(false);
  const [orgModules, setOrgModules] = useState([]);

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, currentOrg?.id]);

  async function fetchData() {
    setLoading(true);
    try {
      const currentRes = await api.get('/organizations/current');
      const curOrg = currentRes.data?.data || null;
      if (curOrg) {
        setCurrentOrgDetails(curOrg);
        setProfileForm(mapOrgToProfileForm(curOrg));
      }

      if (isSuperAdmin) {
        const [orgsRes, regRes] = await Promise.all([
          api.get('/organizations'),
          api.get('/organizations/registry'),
        ]);
        setOrganizations(orgsRes.data.data || []);
        setRegistry(regRes.data.data || []);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: 'Failed to load organisation settings: ' + (err.response?.data?.error?.message || err.message),
      });
    } finally {
      setLoading(false);
    }
  }

  // Summary KPIs for Super Admin Platform Console
  const kpis = useMemo(() => {
    const totalOrgs = organizations.length;
    const activeOrgs = organizations.filter((o) => o.isActive).length;
    const totalUsers = organizations.reduce((acc, o) => acc + (o._count?.users || 0), 0);
    const totalEmployees = organizations.reduce((acc, o) => acc + (o._count?.employees || 0), 0);
    const activeRate = totalOrgs > 0 ? Math.round((activeOrgs / totalOrgs) * 100) : 100;

    return { totalOrgs, activeOrgs, totalUsers, totalEmployees, activeRate };
  }, [organizations]);

  function toggleWorkingDay(dayId) {
    setProfileForm((prev) => {
      const current = Array.isArray(prev.workingDays) ? prev.workingDays : [1, 2, 3, 4, 5];
      const next = current.includes(dayId)
        ? current.filter((d) => d !== dayId)
        : [...current, dayId];
      return { ...prev, workingDays: next };
    });
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const workingDays = Array.isArray(profileForm.workingDays) ? profileForm.workingDays : [1, 2, 3, 4, 5];
      const weeklyOffDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !workingDays.includes(d));
      const payload = {
        ...profileForm,
        weekStartDay: Number(profileForm.weekStartDay),
        financialYearStartMonth: Number(profileForm.financialYearStartMonth),
        workingDays,
        weeklyOffDays,
      };
      const res = await api.put('/organizations/current', payload);
      const updated = res.data.data;
      setCurrentOrgDetails(updated);
      setProfileForm(mapOrgToProfileForm(updated));

      if (currentOrg) {
        dispatch(
          setOrganization({
            ...currentOrg,
            ...updated,
            logo_url: updated.logoUrl || null,
          })
        );
      }
      queryClient.invalidateQueries();
      setFeedback({ type: 'success', message: 'Organisation profile & statutory details saved successfully.' });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.message,
      });
    } finally {
      setSavingProfile(false);
    }
  }

  // Handle Create Organization (Super Admin)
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
      subscriptionPlan: org.subscriptionPlan || 'PRO',
      subscriptionStatus: org.subscriptionStatus || 'ACTIVE',
      maxEmployees: org.maxEmployees || 500,
    });
    setIsEditOpen(true);
  }

  async function handleUpdate(e) {
    e.preventDefault();
    if (!editingOrg) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/organizations/${editingOrg.id}`, editForm);
      const updated = res.data.data;

      setOrganizations((prev) =>
        prev.map((o) => (o.id === updated.id ? { ...o, ...updated, _count: o._count, modules: o.modules } : o))
      );

      if (currentOrg?.id === updated.id) {
        dispatch(setOrganization({ ...currentOrg, ...updated }));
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
        <p>Loading organisation workspace...</p>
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
            <span>{isSuperAdmin ? 'SaaS Platform Console' : 'Organisation Management'}</span>
            <span className="org-breadcrumb__sep">/</span>
            <span className="org-breadcrumb__current">
              {activeTab === 'platform' && isSuperAdmin ? 'Tenant Organizations' : profileForm.name || 'Profile & Statutory'}
            </span>
          </div>
          <h1 className="organizations-page__title">
            {isSuperAdmin && activeTab === 'platform'
              ? 'Platform Organizations'
              : 'Organisation Profile & Statutory Settings'}
          </h1>
          <p className="organizations-page__subtitle">
            {isSuperAdmin && activeTab === 'platform'
              ? 'Provision isolated multi-tenant workspaces, manage subscription tiers, govern modules, and monitor tenant usage.'
              : 'Manage your company legal identity, GST/PAN/TAN compliance, registered & office addresses, bank details, and financial year rules.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {isSuperAdmin && (
            <div className="org-tab-pills">
              <button
                type="button"
                className={`org-tab-pill ${activeTab === 'platform' ? 'org-tab-pill--active' : ''}`}
                onClick={() => setActiveTab('platform')}
              >
                All Tenants ({organizations.length})
              </button>
              <button
                type="button"
                className={`org-tab-pill ${activeTab === 'profile' ? 'org-tab-pill--active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                Current Org Profile
              </button>
            </div>
          )}

          {isSuperAdmin && activeTab === 'platform' && (
            <NeuButton variant="primary" onClick={() => setIsCreateOpen(true)} className="org-create-btn">
              <Plus size={16} strokeWidth={2.4} />
              <span>Provision Organization</span>
            </NeuButton>
          )}
        </div>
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

      {/* ══════════════ ORGANISATION ADMIN PROFILE VIEW ══════════════ */}
      {(!isSuperAdmin || activeTab === 'profile') && (
        <form onSubmit={handleSaveProfile} className="org-profile-sections">
          {/* Plan Summary Strip */}
          {currentOrgDetails && (
            <NeuCard className="org-profile-card org-profile-banner">
              <div className="org-profile-banner__left">
                {profileForm.logoUrl ? (
                  <img src={profileForm.logoUrl} alt="" className="org-profile-banner__logo" />
                ) : (
                  <div className="org-avatar-badge">
                    <span>{(profileForm.name || 'O').charAt(0).toUpperCase()}</span>
                  </div>
                )}
                <div>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                    {profileForm.name || 'Organisation Workspace'}
                  </h2>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                    <span className="org-card__code-pill">{profileForm.code}</span>
                    <NeuBadge variant="info" size="sm">
                      Plan: {currentOrgDetails.subscriptionPlan || 'PRO'}
                    </NeuBadge>
                    <NeuBadge variant={currentOrgDetails.isActive !== false ? 'success' : 'warning'} size="sm">
                      {currentOrgDetails.subscriptionStatus || 'ACTIVE'}
                    </NeuBadge>
                    {currentOrgDetails.maxEmployees && (
                      <span style={{ fontSize: '12px', color: '#64748b' }}>
                        Seat Limit: {currentOrgDetails._count?.employees ?? 0} / {currentOrgDetails.maxEmployees} employees
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <NeuButton type="submit" variant="primary" disabled={savingProfile}>
                <Save size={15} />
                <span>{savingProfile ? 'Saving Changes...' : 'Save Organisation Details'}</span>
              </NeuButton>
            </NeuCard>
          )}

          {/* Section 1: Identity & Contact */}
          <NeuCard className="org-profile-card">
            <div className="org-section-title">
              <Building2 size={18} />
              <div>
                <h3>Identity, Branding &amp; Contact</h3>
                <p>Shown on employee payslips, header bar, and official HR letters.</p>
              </div>
            </div>
            <div className="form-row-2">
              <NeuInput
                label="Organisation Display Name"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
              <NeuInput
                label="Registered Legal Name"
                placeholder="e.g. Acme Payroll Technologies Pvt. Ltd."
                value={profileForm.legalName}
                onChange={(e) => setProfileForm({ ...profileForm, legalName: e.target.value })}
              />
            </div>
            <div className="form-row-2">
              <NeuInput
                label="Organisation Code"
                required
                value={profileForm.code}
                onChange={(e) => setProfileForm({ ...profileForm, code: e.target.value.toUpperCase() })}
              />
              <NeuInput
                label="Logo Image URL"
                placeholder="https://example.com/logo.png"
                value={profileForm.logoUrl}
                onChange={(e) => setProfileForm({ ...profileForm, logoUrl: e.target.value })}
              />
            </div>
            <div className="form-row-3">
              <NeuInput
                label="Official Email"
                type="email"
                placeholder="hr@company.com"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              />
              <NeuInput
                label="Phone Number"
                placeholder="+91 98765 43210"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              />
              <NeuInput
                label="Website"
                placeholder="https://company.com"
                value={profileForm.website}
                onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
              />
            </div>
          </NeuCard>

          {/* Section 2: Addresses & Statutory Registration */}
          <NeuCard className="org-profile-card">
            <div className="org-section-title">
              <FileText size={18} />
              <div>
                <h3>Addresses &amp; Statutory Registration</h3>
                <p>GSTIN, PAN, TAN, CIN and corporate office addresses for statutory compliance.</p>
              </div>
            </div>
            <div className="form-row-2">
              <NeuInput
                label="Registered Office Address"
                placeholder="Full registered address with city & PIN"
                value={profileForm.registeredAddress}
                onChange={(e) => setProfileForm({ ...profileForm, registeredAddress: e.target.value })}
              />
              <NeuInput
                label="Corporate / Operational Address"
                placeholder="Branch or corporate office address"
                value={profileForm.officeAddress}
                onChange={(e) => setProfileForm({ ...profileForm, officeAddress: e.target.value })}
              />
            </div>
            <div className="form-row-4">
              <NeuInput
                label="GSTIN"
                placeholder="27AABCU9603R1ZM"
                value={profileForm.gstin}
                onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })}
              />
              <NeuInput
                label="PAN Number"
                placeholder="AABCU9603R"
                value={profileForm.panNumber}
                onChange={(e) => setProfileForm({ ...profileForm, panNumber: e.target.value.toUpperCase() })}
              />
              <NeuInput
                label="TAN Number"
                placeholder="MUMB12345E"
                value={profileForm.tanNumber}
                onChange={(e) => setProfileForm({ ...profileForm, tanNumber: e.target.value.toUpperCase() })}
              />
              <NeuInput
                label="CIN (Company ID)"
                placeholder="U72900MH2020PTC123456"
                value={profileForm.cinNumber}
                onChange={(e) => setProfileForm({ ...profileForm, cinNumber: e.target.value.toUpperCase() })}
              />
            </div>
          </NeuCard>

          {/* Section 3: Bank & Payroll Disbursement */}
          <NeuCard className="org-profile-card">
            <div className="org-section-title">
              <Landmark size={18} />
              <div>
                <h3>Company Bank &amp; Disbursement Details</h3>
                <p>Primary corporate salary disbursement account details.</p>
              </div>
            </div>
            <div className="form-row-4">
              <NeuInput
                label="Bank Name"
                placeholder="e.g. HDFC Bank"
                value={profileForm.bankName}
                onChange={(e) => setProfileForm({ ...profileForm, bankName: e.target.value })}
              />
              <NeuInput
                label="Account Number"
                placeholder="Corporate salary A/C"
                value={profileForm.bankAccountNumber}
                onChange={(e) => setProfileForm({ ...profileForm, bankAccountNumber: e.target.value })}
              />
              <NeuInput
                label="IFSC Code"
                placeholder="HDFC0001234"
                value={profileForm.bankIfscCode}
                onChange={(e) => setProfileForm({ ...profileForm, bankIfscCode: e.target.value.toUpperCase() })}
              />
              <NeuInput
                label="Branch"
                placeholder="e.g. BKC Mumbai"
                value={profileForm.bankBranch}
                onChange={(e) => setProfileForm({ ...profileForm, bankBranch: e.target.value })}
              />
            </div>
          </NeuCard>

          {/* Section 4: Calendar & Payroll Cycle */}
          <NeuCard className="org-profile-card">
            <div className="org-section-title">
              <Calendar size={18} />
              <div>
                <h3>Financial Year, Localization &amp; Working Days</h3>
                <p>Configure default currency, timezone, financial year cycle, and weekly work schedule.</p>
              </div>
            </div>
            <div className="form-row-4">
              <NeuSelect
                label="Base Currency"
                value={profileForm.currency}
                onChange={(e) => setProfileForm({ ...profileForm, currency: e.target.value })}
                options={CURRENCY_OPTIONS}
              />
              <NeuSelect
                label="Timezone"
                value={profileForm.timezone}
                onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                options={TIMEZONE_OPTIONS}
              />
              <NeuSelect
                label="Financial Year Starts"
                value={String(profileForm.financialYearStartMonth)}
                onChange={(e) => setProfileForm({ ...profileForm, financialYearStartMonth: Number(e.target.value) })}
                options={MONTH_OPTIONS}
              />
              <NeuSelect
                label="Week Start Day"
                value={String(profileForm.weekStartDay)}
                onChange={(e) => setProfileForm({ ...profileForm, weekStartDay: Number(e.target.value) })}
                options={[
                  { value: '1', label: 'Monday' },
                  { value: '0', label: 'Sunday' },
                  { value: '6', label: 'Saturday' },
                ]}
              />
            </div>

            <div style={{ marginTop: '14px' }}>
              <label className="neu-input__label" style={{ display: 'block', marginBottom: '8px' }}>
                Standard Working Days (unchecked days act as Weekly Holidays)
              </label>
              <div className="org-weekday-pills">
                {WEEKDAYS.map((day) => {
                  const active = profileForm.workingDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      className={`org-weekday-pill ${active ? 'org-weekday-pill--active' : ''}`}
                      onClick={() => toggleWorkingDay(day.id)}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <NeuButton type="submit" variant="primary" disabled={savingProfile}>
                <Save size={15} />
                <span>{savingProfile ? 'Saving Changes...' : 'Save Organisation Details'}</span>
              </NeuButton>
            </div>
          </NeuCard>
        </form>
      )}

      {/* ══════════════ SUPER ADMIN PLATFORM VIEW ══════════════ */}
      {isSuperAdmin && activeTab === 'platform' && (
        <>
          <div className="org-kpi-grid">
            <div className="org-kpi-card org-kpi-card--primary">
              <div className="org-kpi-icon-wrap org-kpi-icon-wrap--purple">
                <Building2 size={22} />
              </div>
              <div className="org-kpi-info">
                <span className="org-kpi-label">Organizations</span>
                <div className="org-kpi-value-row">
                  <span className="org-kpi-value">{kpis.totalOrgs}</span>
                  <span className="org-kpi-chip org-kpi-chip--emerald">{kpis.activeOrgs} Active</span>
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

          <div className="organizations-grid">
            {organizations.map((org) => {
              const activeModulesCount = org.modules?.filter((m) => m.isEnabled).length || 0;
              const isCurrentActive = currentOrg?.id === org.id;

              return (
                <NeuCard key={org.id} hover className={`org-card ${isCurrentActive ? 'org-card--current' : ''}`}>
                  <div className="org-card__header">
                    <div className="org-card__identity">
                      <div className="org-avatar-badge">
                        <span>{org.name?.charAt(0)?.toUpperCase() || 'O'}</span>
                      </div>
                      <div className="org-card__titles">
                        <div className="org-card__code-row">
                          <span className="org-card__code-pill">{org.code}</span>
                          <span className="org-active-session-chip">{org.subscriptionPlan || 'PRO'}</span>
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
                    >
                      <Edit3 size={15} />
                    </button>
                  </div>

                  <div className="org-card__metrics-grid">
                    <div className="org-metric-tile org-metric-tile--users">
                      <div className="org-metric-tile__top">
                        <span className="org-metric-tile__label">Users</span>
                        <Users size={15} className="org-metric-tile__icon" />
                      </div>
                      <span className="org-metric-tile__number">{org._count?.users || 0}</span>
                      <span className="org-metric-tile__sub">Accounts</span>
                    </div>

                    <div className="org-metric-tile org-metric-tile--employees">
                      <div className="org-metric-tile__top">
                        <span className="org-metric-tile__label">Employees</span>
                        <Briefcase size={15} className="org-metric-tile__icon" />
                      </div>
                      <span className="org-metric-tile__number">{org._count?.employees || 0}</span>
                      <span className="org-metric-tile__sub">Workforce</span>
                    </div>

                    <div className="org-metric-tile org-metric-tile--modules">
                      <div className="org-metric-tile__top">
                        <span className="org-metric-tile__label">Payruns</span>
                        <Layers size={15} className="org-metric-tile__icon" />
                      </div>
                      <span className="org-metric-tile__number">{org._count?.payruns || 0}</span>
                      <span className="org-metric-tile__sub">{activeModulesCount} modules</span>
                    </div>

                    <div className="org-metric-tile org-metric-tile--currency">
                      <div className="org-metric-tile__top">
                        <span className="org-metric-tile__label">Currency</span>
                        <Coins size={15} className="org-metric-tile__icon" />
                      </div>
                      <span className="org-metric-tile__number">{org.currency || 'INR'}</span>
                      <span className="org-metric-tile__sub">{org.subscriptionStatus || 'ACTIVE'}</span>
                    </div>
                  </div>

                  <div className="org-card__meta-strip">
                    <div className="org-meta-pill">
                      <Clock size={13} />
                      <span>{org.timezone || 'Asia/Kolkata'}</span>
                    </div>
                    <div className="org-meta-pill">
                      <Calendar size={13} />
                      <span>{org.dateFormat || 'YYYY-MM-DD'}</span>
                    </div>
                  </div>

                  <div className="org-card__footer">
                    <button type="button" className="org-action-btn org-action-btn--edit" onClick={() => openEditModal(org)}>
                      <Edit3 size={14} />
                      <span>Edit &amp; Plan</span>
                    </button>
                    <button type="button" className="org-action-btn org-action-btn--modules" onClick={() => openModulesModal(org)}>
                      <Sliders size={14} />
                      <span>Modules</span>
                    </button>
                    <button
                      type="button"
                      className={`org-action-btn ${org.isActive ? 'org-action-btn--deactivate' : 'org-action-btn--activate'}`}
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
        </>
      )}

      {/* ─── EDIT ORGANIZATION & SUBSCRIPTION MODAL (SUPER ADMIN) ─── */}
      <NeuModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={`Edit Organization: ${editingOrg?.name || ''}`}
        subtitle="Update tenant details, subscription tier, seat limit, and operational status."
        maxWidth="680px"
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setIsEditOpen(false)}>Cancel</NeuButton>
            <NeuButton variant="primary" onClick={handleUpdate} disabled={submitting}>
              {submitting ? 'Saving Changes...' : 'Save Organization'}
            </NeuButton>
          </>
        }
      >
        <form onSubmit={handleUpdate} className="modal-form-stack">
          <NeuInput
            label="Organization Full Name"
            required
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
          />
          <div className="form-row-2">
            <NeuInput
              label="Organization Code"
              required
              value={editForm.code}
              onChange={(e) => setEditForm({ ...editForm, code: e.target.value.toUpperCase() })}
            />
            <NeuInput
              label="URL Slug"
              required
              value={editForm.slug}
              onChange={(e) => setEditForm({ ...editForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
            />
          </div>
          <div className="form-row-3">
            <NeuSelect
              label="Subscription Plan"
              value={editForm.subscriptionPlan}
              onChange={(e) => setEditForm({ ...editForm, subscriptionPlan: e.target.value })}
              options={[
                { value: 'FREE', label: 'FREE' },
                { value: 'STARTER', label: 'STARTER' },
                { value: 'PRO', label: 'PRO' },
                { value: 'ENTERPRISE', label: 'ENTERPRISE' },
              ]}
            />
            <NeuSelect
              label="Subscription Status"
              value={editForm.subscriptionStatus}
              onChange={(e) => setEditForm({ ...editForm, subscriptionStatus: e.target.value })}
              options={[
                { value: 'ACTIVE', label: 'ACTIVE' },
                { value: 'TRIAL', label: 'TRIAL' },
                { value: 'PAST_DUE', label: 'PAST DUE' },
                { value: 'SUSPENDED', label: 'SUSPENDED' },
              ]}
            />
            <NeuInput
              label="Max Employees"
              type="number"
              min={1}
              value={editForm.maxEmployees}
              onChange={(e) => setEditForm({ ...editForm, maxEmployees: Number(e.target.value) || 500 })}
            />
          </div>
          <div className="form-row-2">
            <NeuSelect
              label="Base Currency"
              value={editForm.currency}
              onChange={(e) => setEditForm({ ...editForm, currency: e.target.value })}
              options={CURRENCY_OPTIONS}
            />
            <NeuSelect
              label="Timezone"
              value={editForm.timezone}
              onChange={(e) => setEditForm({ ...editForm, timezone: e.target.value })}
              options={TIMEZONE_OPTIONS}
            />
          </div>
          <div className="org-modal-status-toggle">
            <label className="neu-input__label">Organization Status</label>
            <NeuToggle
              checked={editForm.isActive}
              onChange={(val) => setEditForm({ ...editForm, isActive: val })}
              label={editForm.isActive ? 'Active Tenant' : 'Suspended Tenant'}
            />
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
            <NeuButton variant="secondary" onClick={() => setIsCreateOpen(false)}>Cancel</NeuButton>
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
              required
              value={createForm.code}
              onChange={(e) => setCreateForm({ ...createForm, code: e.target.value.toUpperCase() })}
            />
            <NeuInput
              label="URL Slug"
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
              options={CURRENCY_OPTIONS}
            />
            <NeuSelect
              label="Timezone"
              value={createForm.timezone}
              onChange={(e) => setCreateForm({ ...createForm, timezone: e.target.value })}
              options={TIMEZONE_OPTIONS}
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
          <NeuButton variant="primary" onClick={() => setIsModulesModalOpen(false)}>Done</NeuButton>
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
                  <NeuBadge variant="info" size="sm">Core Required</NeuBadge>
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
