import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { api } from '../../../lib/api.js';
import { updateOrganizationModule, setOrganization, updateHrmsSettings } from '../../../store/slices/authSlice.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuTabs from '../../../components/ui/NeuTabs.jsx';
import './CustomizationPage.scss';

export default function CustomizationPage() {
  const dispatch = useDispatch();
  const currentOrg = useSelector((s) => s.auth.organization);
  const user = useSelector((s) => s.auth.user);

  const [activeTab, setActiveTab] = useState('modules');
  const [loading, setLoading] = useState(true);
  const [registry, setRegistry] = useState([]);
  const [orgData, setOrgData] = useState(null);
  const [customFields, setCustomFields] = useState([]);
  const [feedback, setFeedback] = useState(null);

  // Modals
  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [fieldForm, setFieldForm] = useState({
    fieldLabel: '',
    fieldName: '',
    fieldType: 'text',
    isRequired: false,
    section: 'additional',
    optionsText: '',
  });

  // Dependency Alert Modal
  const [dependencyAlert, setDependencyAlert] = useState(null);

  // Preferences form state
  const [prefsForm, setPrefsForm] = useState({
    name: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: 'HH:mm',
    weekStartDay: 1,
  });

  // Dashboard customization state
  const [dashWidgets, setDashWidgets] = useState({
    kpiCards: true,
    payrollTrends: true,
    departmentBreakdown: true,
    recentBatches: true,
    attendanceHealth: true,
  });

  // Centralized HRMS & Overtime settings state
  const [hrmsForm, setHrmsForm] = useState({
    overtimePayEnabled: true,
    overtimeRateType: 'MULTIPLIER',
    overtimeMultiplier: 1.5,
    overtimeFixedHourlyRate: 0,
    overtimeStandardDailyHours: 8,
    overtimeStandardMonthlyDays: 22,
    overtimeRequireApproval: false,
    automaticAttendanceEnabled: false,
    automaticAttendanceDefaultLocation: 'OFFICE',
    workFromHomeEnabled: true,
    workFromOfficeEnabled: true,
    clientLocationEnabled: true,
    otherLocationEnabled: true,
    employeeSelfServiceEnabled: true,
    employeePayslipDownloadEnabled: true,
    performanceReviewEnabled: true,
    companyPoliciesEnabled: true,
    employeeDocumentUploadEnabled: true,
    showBirthdaysOnDashboard: true,
  });
  const [savingHrms, setSavingHrms] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [regRes, orgRes, fieldsRes, dashRes, hrmsRes] = await Promise.all([
        api.get('/organizations/registry'),
        api.get('/organizations/current'),
        api.get('/organizations/current/custom-fields'),
        api.get('/organizations/current/settings/dashboard').catch(() => ({ data: { data: {} } })),
        api.get('/organizations/current/hrms-settings').catch(() => ({ data: { data: null } })),
      ]);

      setRegistry(regRes.data.data || []);
      setOrgData(orgRes.data.data);
      dispatch(setOrganization(orgRes.data.data));
      setCustomFields(fieldsRes.data.data || []);
      if (hrmsRes.data?.data) {
        setHrmsForm((prev) => ({ ...prev, ...hrmsRes.data.data }));
        dispatch(updateHrmsSettings(hrmsRes.data.data));
      }

      const org = orgRes.data.data;
      setPrefsForm({
        name: org.name || '',
        currency: org.currency || 'INR',
        timezone: org.timezone || 'Asia/Kolkata',
        dateFormat: org.dateFormat || 'YYYY-MM-DD',
        timeFormat: org.timeFormat || 'HH:mm',
        weekStartDay: org.weekStartDay || 1,
      });

      if (dashRes.data?.data?.visibleWidgets) {
        const vw = dashRes.data.data.visibleWidgets;
        setDashWidgets({
          kpiCards: vw.includes('kpiCards'),
          payrollTrends: vw.includes('payrollTrends'),
          departmentBreakdown: vw.includes('departmentBreakdown'),
          recentBatches: vw.includes('recentBatches'),
          attendanceHealth: vw.includes('attendanceHealth'),
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to load customization settings: ' + err.message });
    } finally {
      setLoading(false);
    }
  }

  function getModuleStatus(moduleId) {
    if (!orgData?.modules) return { isEnabled: true, isAvailable: true, settings: {} };
    const m = orgData.modules.find((mod) => mod.moduleId === moduleId);
    if (!m) return { isEnabled: true, isAvailable: true, settings: {} };
    return m;
  }

  async function handleToggleModule(moduleMeta, nextState) {
    // If enabling, check dependencies
    if (nextState && moduleMeta.dependencies?.length > 0) {
      const missing = moduleMeta.dependencies.filter((depId) => {
        const status = getModuleStatus(depId);
        return !status.isEnabled;
      });

      if (missing.length > 0) {
        const depNames = missing
          .map((d) => registry.find((r) => r.id === d)?.name || d)
          .join(', ');

        setDependencyAlert({
          targetModule: moduleMeta,
          missingDependencies: missing,
          message: `Enabling ${moduleMeta.name} requires ${depNames} to be enabled first. Would you like to enable the required dependencies now?`,
        });
        return;
      }
    }

    await applyModuleToggle(moduleMeta.id, nextState);
  }

  async function applyModuleToggle(moduleId, isEnabled, settings) {
    try {
      const currentStatus = getModuleStatus(moduleId);
      const res = await api.put(`/organizations/current/modules/${moduleId}`, {
        isEnabled,
        settings: settings !== undefined ? settings : currentStatus.settings || {},
      });

      const updated = res.data.data;
      dispatch(updateOrganizationModule(updated));

      // Update local state
      setOrgData((prev) => {
        if (!prev) return prev;
        const modules = [...(prev.modules || [])];
        const idx = modules.findIndex((m) => m.moduleId === moduleId);
        if (idx !== -1) {
          modules[idx] = updated;
        } else {
          modules.push(updated);
        }
        return { ...prev, modules };
      });

      setFeedback({
        type: 'success',
        message: `${registry.find((m) => m.id === moduleId)?.name || moduleId} ${isEnabled ? 'enabled' : 'disabled'} successfully.`,
      });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message });
    }
  }

  async function handleConfirmDependencies() {
    if (!dependencyAlert) return;
    const { targetModule, missingDependencies } = dependencyAlert;
    setDependencyAlert(null);

    try {
      for (const depId of missingDependencies) {
        await applyModuleToggle(depId, true);
      }
      await applyModuleToggle(targetModule.id, true);
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to enable dependencies: ' + err.message });
    }
  }

  async function handleToggleSubmodule(moduleId, subId, checked) {
    const status = getModuleStatus(moduleId);
    const updatedSettings = { ...(status.settings || {}), [subId]: checked };
    await applyModuleToggle(moduleId, status.isEnabled, updatedSettings);
  }

  async function handleSavePreferences(e) {
    e.preventDefault();
    try {
      const res = await api.put('/organizations/current', prefsForm);
      setOrgData((prev) => ({ ...prev, ...res.data.data }));
      dispatch(setOrganization({ ...orgData, ...res.data.data }));
      setFeedback({ type: 'success', message: 'Organization preferences saved successfully!' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleSaveDashboardConfig() {
    try {
      const visibleWidgets = Object.keys(dashWidgets).filter((k) => dashWidgets[k]);
      await api.post('/organizations/current/settings/dashboard', { visibleWidgets });
      setFeedback({ type: 'success', message: 'Dashboard layout preferences updated!' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleSaveCustomField(e) {
    e.preventDefault();
    try {
      const options =
        fieldForm.fieldType === 'dropdown'
          ? fieldForm.optionsText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : null;

      const res = await api.post('/organizations/current/custom-fields', {
        fieldName: fieldForm.fieldName || fieldForm.fieldLabel.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        fieldLabel: fieldForm.fieldLabel,
        fieldType: fieldForm.fieldType,
        isRequired: fieldForm.isRequired,
        section: fieldForm.section,
        options,
      });

      setCustomFields((prev) => [...prev.filter((f) => f.id !== res.data.data.id), res.data.data]);
      setIsFieldModalOpen(false);
      setFieldForm({
        fieldLabel: '',
        fieldName: '',
        fieldType: 'text',
        isRequired: false,
        section: 'additional',
        optionsText: '',
      });
      setFeedback({ type: 'success', message: 'Custom employee field created!' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteCustomField(fieldId) {
    if (!window.confirm('Are you sure you want to remove this custom field? Existing values will be preserved.')) return;
    try {
      await api.delete(`/organizations/current/custom-fields/${fieldId}`);
      setCustomFields((prev) => prev.filter((f) => f.id !== fieldId));
      setFeedback({ type: 'success', message: 'Field removed from active forms.' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleSaveHrmsSettings(e) {
    if (e?.preventDefault) e.preventDefault();
    setSavingHrms(true);
    try {
      const payload = {
        ...hrmsForm,
        overtimeMultiplier: Number(hrmsForm.overtimeMultiplier) || 1.5,
        overtimeFixedHourlyRate: Number(hrmsForm.overtimeFixedHourlyRate) || 0,
        overtimeStandardDailyHours: Number(hrmsForm.overtimeStandardDailyHours) || 8,
        overtimeStandardMonthlyDays: Number(hrmsForm.overtimeStandardMonthlyDays) || 22,
      };
      const res = await api.put('/organizations/current/hrms-settings', payload);
      const saved = res.data?.data || payload;
      setHrmsForm((prev) => ({ ...prev, ...saved }));
      dispatch(updateHrmsSettings(saved));
      setFeedback({ type: 'success', message: 'HRMS & Payroll Rules saved. Historical payroll records remain preserved.' });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error?.message || err.message || 'Failed to save HRMS settings' });
    } finally {
      setSavingHrms(false);
    }
  }

  const tabs = [
    { id: 'modules', label: 'Modules Catalog', icon: '📦' },
    { id: 'hrms', label: 'HRMS & Payroll Rules', icon: '🛡️' },
    { id: 'submodules', label: 'Feature Preferences', icon: '⚙️' },
    { id: 'fields', label: 'Employee Fields', icon: '📝' },
    { id: 'dashboard', label: 'Dashboard Layout', icon: '📊' },
    { id: 'preferences', label: 'Organization Preferences', icon: '🏢' },
  ];

  if (loading) {
    return (
      <div className="customization-page customization-page--loading">
        <div className="neu-spinner" />
        <p>Loading customization center...</p>
      </div>
    );
  }

  return (
    <div className="customization-page">
      {/* Top Banner / Header */}
      <div className="customization-page__header">
        <div>
          <h1 className="customization-page__title">Customization Center</h1>
          <p className="customization-page__subtitle">
            Configure active modules, business features, custom employee attributes, and organization preferences for{' '}
            <strong>{orgData?.name || 'Your Organization'}</strong>.
          </p>
        </div>
        <NeuBadge variant="primary" size="md">
          {orgData?.code || 'ORG'}
        </NeuBadge>
      </div>

      {feedback && (
        <div className={`customization-page__alert customization-page__alert--${feedback.type}`}>
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)}>×</button>
        </div>
      )}

      {/* Segmented Neumorphic Tabs */}
      <div className="customization-page__tabs-wrap">
        <NeuTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* ─── TAB 1: MODULES CATALOG ─── */}
      {activeTab === 'modules' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro">
            <h3>Active Modules</h3>
            <p>
              Enable or disable entire functional modules. Disabled modules are immediately hidden from navigation and
              restricted from API access, while preserving all database records safely.
            </p>
          </div>

          <div className="modules-grid">
            {registry.map((mod) => {
              const status = getModuleStatus(mod.id);
              const isLocked = !status.isAvailable;
              const isCore = mod.isCore;

              return (
                <NeuCard key={mod.id} hover className={`module-card ${!status.isEnabled ? 'module-card--disabled' : ''}`}>
                  <div className="module-card__header">
                    <div className="module-card__badge-row">
                      <NeuBadge variant={status.isEnabled ? 'success' : 'neutral'} size="sm">
                        {status.isEnabled ? 'Active' : 'Disabled'}
                      </NeuBadge>
                      <span className="module-card__category">{mod.category}</span>
                    </div>
                    <h4 className="module-card__name">{mod.name}</h4>
                    <p className="module-card__desc">{mod.description}</p>
                  </div>

                  <div className="module-card__footer">
                    {mod.dependencies?.length > 0 && (
                      <div className="module-card__deps">
                        Requires:{' '}
                        {mod.dependencies
                          .map((d) => registry.find((r) => r.id === d)?.name || d)
                          .join(', ')}
                      </div>
                    )}

                    <div className="module-card__actions">
                      {isLocked ? (
                        <NeuBadge variant="warning" size="sm">
                          Locked by System Admin
                        </NeuBadge>
                      ) : isCore ? (
                        <NeuBadge variant="info" size="sm">
                          Core Required
                        </NeuBadge>
                      ) : (
                        <NeuToggle
                          checked={status.isEnabled}
                          onChange={(val) => handleToggleModule(mod, val)}
                          label={status.isEnabled ? 'Enabled' : 'Disabled'}
                        />
                      )}
                    </div>
                  </div>
                </NeuCard>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── TAB 2: SUBMODULES / FEATURE PREFERENCES ─── */}
      {activeTab === 'submodules' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro">
            <h3>Module Feature Preferences</h3>
            <p>Fine-tune specific sub-features within each enabled module without writing code.</p>
          </div>

          <div className="submodules-stack">
            {registry
              .filter((mod) => mod.availableSubmodules?.length > 0 && getModuleStatus(mod.id).isEnabled)
              .map((mod) => {
                const status = getModuleStatus(mod.id);
                const currentSettings = status.settings || {};

                return (
                  <NeuCard key={mod.id} className="submodule-group-card">
                    <div className="submodule-group-card__header">
                      <h4>{mod.name} Subfeatures</h4>
                      <NeuBadge variant="primary" size="sm">
                        {mod.category}
                      </NeuBadge>
                    </div>

                    <div className="submodule-group-card__items">
                      {mod.availableSubmodules.map((sub) => {
                        const isChecked =
                          currentSettings[sub.id] !== undefined ? currentSettings[sub.id] : sub.default;

                        return (
                          <div key={sub.id} className="submodule-row">
                            <NeuToggle
                              checked={!!isChecked}
                              onChange={(val) => handleToggleSubmodule(mod.id, sub.id, val)}
                              label={sub.name}
                              description={sub.description}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </NeuCard>
                );
              })}
          </div>
        </div>
      )}

      {/* ─── TAB 3: CUSTOM EMPLOYEE FIELDS ─── */}
      {activeTab === 'fields' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro flex-between">
            <div>
              <h3>Custom Employee Fields</h3>
              <p>Add specialized attributes to employee profiles (e.g., Blood Group, Emergency Contact, Passport).</p>
            </div>
            <NeuButton variant="primary" onClick={() => setIsFieldModalOpen(true)}>
              + Add Custom Field
            </NeuButton>
          </div>

          {customFields.length === 0 ? (
            <NeuCard variant="inset" className="empty-fields-box">
              <p>No custom employee fields configured yet. Click above to create one.</p>
            </NeuCard>
          ) : (
            <div className="fields-grid">
              {customFields.map((field) => (
                <NeuCard key={field.id} className="field-card">
                  <div className="field-card__main">
                    <div className="field-card__header">
                      <span className="field-card__label">{field.fieldLabel}</span>
                      <NeuBadge variant="neutral" size="sm">
                        {field.fieldType}
                      </NeuBadge>
                    </div>
                    <code className="field-card__name">customValues.{field.fieldName}</code>
                    <div className="field-card__meta">
                      Section: <strong>{field.section}</strong> | Required:{' '}
                      <strong>{field.isRequired ? 'Yes' : 'No'}</strong>
                    </div>
                    {field.options && Array.isArray(field.options) && (
                      <div className="field-card__options">
                        Options: {field.options.slice(0, 4).join(', ')}
                        {field.options.length > 4 && '...'}
                      </div>
                    )}
                  </div>
                  <div className="field-card__actions">
                    <NeuButton variant="danger" size="sm" onClick={() => handleDeleteCustomField(field.id)}>
                      Remove
                    </NeuButton>
                  </div>
                </NeuCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 4: DASHBOARD LAYOUT ─── */}
      {activeTab === 'dashboard' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro">
            <h3>Dashboard Layout & Widget Controls</h3>
            <p>Customize which live cards and metric panels appear on your organization's dashboard.</p>
          </div>

          <NeuCard className="dashboard-customizer-card">
            <div className="dash-widget-list">
              <NeuToggle
                checked={dashWidgets.kpiCards}
                onChange={(val) => setDashWidgets((prev) => ({ ...prev, kpiCards: val }))}
                label="Executive KPI Metric Cards"
                description="Total Net Paid, Payslips Issued, Average Salary, and Attendance Health indicators."
              />
              <NeuToggle
                checked={dashWidgets.payrollTrends}
                onChange={(val) => setDashWidgets((prev) => ({ ...prev, payrollTrends: val }))}
                label="Monthly Payroll Trend Visualizer"
                description="Comparative bar visualizer showing Gross vs Net salary expenditures."
              />
              <NeuToggle
                checked={dashWidgets.departmentBreakdown}
                onChange={(val) => setDashWidgets((prev) => ({ ...prev, departmentBreakdown: val }))}
                label="Department Cost Allocation"
                description="Percentage salary cost distribution across engineering, sales, marketing, etc."
              />
              <NeuToggle
                checked={dashWidgets.recentBatches}
                onChange={(val) => setDashWidgets((prev) => ({ ...prev, recentBatches: val }))}
                label="Recent Payrun Batches"
                description="Quick table showing recent payroll runs with status and disbursement totals."
              />
              <NeuToggle
                checked={dashWidgets.attendanceHealth}
                onChange={(val) => setDashWidgets((prev) => ({ ...prev, attendanceHealth: val }))}
                label="Attendance & Time Off Snapshot"
                description="On-time presence rates, overtime hours logged, and upcoming leave requests."
              />
            </div>

            <div className="dashboard-customizer-card__footer">
              <NeuButton variant="primary" onClick={handleSaveDashboardConfig}>
                Save Dashboard Layout
              </NeuButton>
            </div>
          </NeuCard>
        </div>
      )}

      {/* ─── TAB 5: PREFERENCES ─── */}
      {activeTab === 'preferences' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro">
            <h3>Organization Business Preferences</h3>
            <p>Configure company name, currency, timezone, and calendar settings.</p>
          </div>

          <NeuCard className="preferences-card">
            <form onSubmit={handleSavePreferences} className="preferences-form">
              <div className="form-grid">
                <NeuInput
                  label="Organization Name"
                  required
                  value={prefsForm.name}
                  onChange={(e) => setPrefsForm({ ...prefsForm, name: e.target.value })}
                />
                <NeuSelect
                  label="Default Currency"
                  value={prefsForm.currency}
                  onChange={(e) => setPrefsForm({ ...prefsForm, currency: e.target.value })}
                  options={[
                    { value: 'INR', label: 'INR (₹) - Indian Rupee' },
                    { value: 'USD', label: 'USD ($) - US Dollar' },
                    { value: 'EUR', label: 'EUR (€) - Euro' },
                    { value: 'GBP', label: 'GBP (£) - British Pound' },
                    { value: 'CAD', label: 'CAD ($) - Canadian Dollar' },
                    { value: 'AED', label: 'AED (د.إ) - UAE Dirham' },
                  ]}
                />
                <NeuSelect
                  label="Timezone"
                  value={prefsForm.timezone}
                  onChange={(e) => setPrefsForm({ ...prefsForm, timezone: e.target.value })}
                  options={[
                    { value: 'Asia/Kolkata', label: 'Asia/Kolkata (GMT+5:30)' },
                    { value: 'UTC', label: 'UTC (GMT+0:00)' },
                    { value: 'America/New_York', label: 'America/New_York (EST)' },
                    { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST)' },
                    { value: 'Europe/London', label: 'Europe/London (GMT)' },
                    { value: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4)' },
                  ]}
                />
                <NeuSelect
                  label="Date Display Format"
                  value={prefsForm.dateFormat}
                  onChange={(e) => setPrefsForm({ ...prefsForm, dateFormat: e.target.value })}
                  options={[
                    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (e.g. 2026-08-31)' },
                    { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (e.g. 31/08/2026)' },
                    { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (e.g. 08/31/2026)' },
                  ]}
                />
                <NeuSelect
                  label="Time Format"
                  value={prefsForm.timeFormat}
                  onChange={(e) => setPrefsForm({ ...prefsForm, timeFormat: e.target.value })}
                  options={[
                    { value: 'HH:mm', label: '24-hour (14:30)' },
                    { value: 'hh:mm a', label: '12-hour (02:30 PM)' },
                  ]}
                />
                <NeuSelect
                  label="Week Start Day"
                  value={prefsForm.weekStartDay}
                  onChange={(e) => setPrefsForm({ ...prefsForm, weekStartDay: parseInt(e.target.value, 10) })}
                  options={[
                    { value: 1, label: 'Monday' },
                    { value: 0, label: 'Sunday' },
                    { value: 6, label: 'Saturday' },
                  ]}
                />
              </div>

              <div className="preferences-form__actions">
                <NeuButton variant="primary" type="submit">
                  Save Changes
                </NeuButton>
              </div>
            </form>
          </NeuCard>
        </div>
      )}

      {/* ─── TAB 6: HRMS & PAYROLL RULES ─── */}
      {activeTab === 'hrms' && (
        <div className="customization-page__section">
          <div className="customization-page__section-intro">
            <h3>Centralised HRMS &amp; Payroll Configuration</h3>
            <p>
              Control organisation-level Overtime Pay, Automatic Attendance, Work Locations, and Employee Self-Service modules.
              Disabling a feature preserves all historical records and never recalculates finalized payslips.
            </p>
          </div>

          <form onSubmit={handleSaveHrmsSettings} style={{ display: 'grid', gap: '1.25rem' }}>
            <NeuCard className="dashboard-customizer-card">
              <h4 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                Feature Toggles
              </h4>
              <div className="dash-widget-list">
                <NeuToggle
                  checked={hrmsForm.overtimePayEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, overtimePayEnabled: val }))}
                  label="Overtime Pay in Payroll"
                  description="Include eligible overtime earnings in new payroll runs. Overtime hours continue to be tracked in attendance even when disabled."
                />
                <NeuToggle
                  checked={hrmsForm.automaticAttendanceEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, automaticAttendanceEnabled: val }))}
                  label="Automatic Attendance System"
                  description="Automatically mark scheduled working days as Present unless an employee has approved leave, holiday, weekly off, or a manual entry."
                />
                <NeuToggle
                  checked={hrmsForm.workFromOfficeEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, workFromOfficeEnabled: val }))}
                  label="Work From Office (WFO)"
                  description="Allow employees and managers to log on-site office attendance."
                />
                <NeuToggle
                  checked={hrmsForm.workFromHomeEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, workFromHomeEnabled: val }))}
                  label="Work From Home (WFH)"
                  description="Allow employees and managers to record remote Work From Home check-ins."
                />
                <NeuToggle
                  checked={hrmsForm.clientLocationEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, clientLocationEnabled: val }))}
                  label="Client Location / On-Site"
                  description="Allow logging attendance from external client sites."
                />
                <NeuToggle
                  checked={hrmsForm.otherLocationEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, otherLocationEnabled: val }))}
                  label="Other Work Locations"
                  description="Allow coworking spaces, field travel, or custom work location notes."
                />
                <NeuToggle
                  checked={hrmsForm.employeeSelfServiceEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, employeeSelfServiceEnabled: val }))}
                  label="Employee Self-Service (ESS) Portal"
                  description="Enable the self-service employee dashboard and profile portal."
                />
                <NeuToggle
                  checked={hrmsForm.employeePayslipDownloadEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, employeePayslipDownloadEnabled: val }))}
                  label="Employee Payslip PDF Download"
                  description="Allow employees to view and download their own published/finalized monthly PDF payslips."
                />
                <NeuToggle
                  checked={hrmsForm.performanceReviewEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, performanceReviewEnabled: val }))}
                  label="Performance Review System"
                  description="Enable review templates, employee self-assessments, and manager evaluations."
                />
                <NeuToggle
                  checked={hrmsForm.companyPoliciesEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, companyPoliciesEnabled: val }))}
                  label="Company Policies & Acknowledgements"
                  description="Enable publishing company policies, versioning, PDF guides, and employee sign-offs."
                />
                <NeuToggle
                  checked={hrmsForm.employeeDocumentUploadEnabled}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, employeeDocumentUploadEnabled: val }))}
                  label="Employee Contracts & Document Vault"
                  description="Enable HR document uploads, version tracking, and employee contract downloads."
                />
                <NeuToggle
                  checked={hrmsForm.showBirthdaysOnDashboard}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, showBirthdaysOnDashboard: val }))}
                  label="Show Upcoming Birthdays Alert"
                  description="Display upcoming employee birthdays in HR Dashboard alerts when privacy policy allows."
                />
              </div>
            </NeuCard>

            <NeuCard className="preferences-card">
              <h4 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                Overtime Calculation &amp; Automatic Attendance Rules
              </h4>
              <div className="form-grid">
                <NeuSelect
                  label="Overtime Rate Calculation Method"
                  value={hrmsForm.overtimeRateType}
                  onChange={(e) => setHrmsForm({ ...hrmsForm, overtimeRateType: e.target.value })}
                  options={[
                    { value: 'MULTIPLIER', label: 'Hourly Salary Multiplier (e.g. 1.5x)' },
                    { value: 'FIXED_HOURLY', label: 'Fixed Hourly Overtime Rate' },
                  ]}
                />
                {hrmsForm.overtimeRateType === 'MULTIPLIER' ? (
                  <NeuInput
                    label="Overtime Rate Multiplier"
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="5"
                    value={hrmsForm.overtimeMultiplier}
                    onChange={(e) => setHrmsForm({ ...hrmsForm, overtimeMultiplier: e.target.value })}
                  />
                ) : (
                  <NeuInput
                    label="Fixed Hourly Overtime Rate"
                    type="number"
                    step="1"
                    min="0"
                    value={hrmsForm.overtimeFixedHourlyRate}
                    onChange={(e) => setHrmsForm({ ...hrmsForm, overtimeFixedHourlyRate: e.target.value })}
                  />
                )}
                <NeuInput
                  label="Standard Daily Working Hours"
                  type="number"
                  step="0.5"
                  min="1"
                  max="16"
                  value={hrmsForm.overtimeStandardDailyHours}
                  onChange={(e) => setHrmsForm({ ...hrmsForm, overtimeStandardDailyHours: e.target.value })}
                />
                <NeuInput
                  label="Standard Working Days / Month"
                  type="number"
                  min="1"
                  max="31"
                  value={hrmsForm.overtimeStandardMonthlyDays}
                  onChange={(e) => setHrmsForm({ ...hrmsForm, overtimeStandardMonthlyDays: e.target.value })}
                />
                <NeuSelect
                  label="Default Auto-Attendance Work Location"
                  value={hrmsForm.automaticAttendanceDefaultLocation}
                  onChange={(e) => setHrmsForm({ ...hrmsForm, automaticAttendanceDefaultLocation: e.target.value })}
                  options={[
                    { value: 'OFFICE', label: 'Work From Office (WFO)' },
                    { value: 'HOME', label: 'Work From Home (WFH)' },
                    { value: 'CLIENT', label: 'Client Location' },
                  ]}
                />
              </div>

              <div style={{ marginTop: '1rem' }}>
                <NeuToggle
                  checked={hrmsForm.overtimeRequireApproval}
                  onChange={(val) => setHrmsForm((prev) => ({ ...prev, overtimeRequireApproval: val }))}
                  label="Require Manager / HR Overtime Approval"
                  description="When enabled, only attendance records explicitly marked as Overtime Approved will be paid."
                />
              </div>

              <div className="preferences-form__actions" style={{ marginTop: '1.25rem' }}>
                <NeuButton variant="primary" type="submit" disabled={savingHrms}>
                  {savingHrms ? 'Saving Rules...' : 'Save HRMS & Payroll Rules'}
                </NeuButton>
              </div>
            </NeuCard>
          </form>
        </div>
      )}

      {/* ─── ADD CUSTOM FIELD MODAL ─── */}
      <NeuModal
        isOpen={isFieldModalOpen}
        onClose={() => setIsFieldModalOpen(false)}
        title="Add Custom Employee Field"
        subtitle="This attribute will appear dynamically in employee creation and profile screens."
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setIsFieldModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton variant="primary" onClick={handleSaveCustomField}>
              Save Field
            </NeuButton>
          </>
        }
      >
        <form onSubmit={handleSaveCustomField} className="modal-form-stack">
          <NeuInput
            label="Field Label"
            placeholder="e.g. Emergency Blood Group"
            required
            value={fieldForm.fieldLabel}
            onChange={(e) => setFieldForm({ ...fieldForm, fieldLabel: e.target.value })}
          />
          <NeuSelect
            label="Field Type"
            value={fieldForm.fieldType}
            onChange={(e) => setFieldForm({ ...fieldForm, fieldType: e.target.value })}
            options={[
              { value: 'text', label: 'Single-line Text' },
              { value: 'number', label: 'Number' },
              { value: 'date', label: 'Date Picker' },
              { value: 'dropdown', label: 'Dropdown Selection' },
              { value: 'boolean', label: 'Yes / No Checkbox' },
              { value: 'multiline', label: 'Multi-line Notes' },
            ]}
          />
          {fieldForm.fieldType === 'dropdown' && (
            <div className="neu-field">
              <label className="neu-field__label">Dropdown Options (one per line)</label>
              <textarea
                className="neu-field__input"
                rows={4}
                placeholder="Option 1&#10;Option 2&#10;Option 3"
                value={fieldForm.optionsText}
                onChange={(e) => setFieldForm({ ...fieldForm, optionsText: e.target.value })}
              />
            </div>
          )}
          <NeuSelect
            label="Section"
            value={fieldForm.section}
            onChange={(e) => setFieldForm({ ...fieldForm, section: e.target.value })}
            options={[
              { value: 'additional', label: 'Additional Information (Optional)' },
              { value: 'personal', label: 'Personal Information' },
              { value: 'compliance', label: 'Legal & Compliance' },
            ]}
          />
          <NeuToggle
            checked={fieldForm.isRequired}
            onChange={(val) => setFieldForm({ ...fieldForm, isRequired: val })}
            label="Mandatory Field"
            description="Require this attribute when creating or updating employee records."
          />
        </form>
      </NeuModal>

      {/* ─── DEPENDENCY CONFIRMATION MODAL ─── */}
      <NeuModal
        isOpen={!!dependencyAlert}
        onClose={() => setDependencyAlert(null)}
        title="Module Dependency Required"
        footer={
          <>
            <NeuButton variant="secondary" onClick={() => setDependencyAlert(null)}>
              Cancel
            </NeuButton>
            <NeuButton variant="primary" onClick={handleConfirmDependencies}>
              Enable Required Dependencies
            </NeuButton>
          </>
        }
      >
        <p className="dependency-alert-message">{dependencyAlert?.message}</p>
      </NeuModal>
    </div>
  );
}
