import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { api } from '../../../lib/api.js';
import NeuCard from '../../../components/ui/NeuCard.jsx';
import NeuButton from '../../../components/ui/NeuButton.jsx';
import NeuInput from '../../../components/ui/NeuInput.jsx';
import NeuSelect from '../../../components/ui/NeuSelect.jsx';
import NeuToggle from '../../../components/ui/NeuToggle.jsx';
import NeuBadge from '../../../components/ui/NeuBadge.jsx';
import NeuModal from '../../../components/ui/NeuModal.jsx';
import NeuTabs from '../../../components/ui/NeuTabs.jsx';
import Skeleton from '../../../components/ui/Skeleton.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import './CelebrationsPage.scss';

export default function CelebrationsPage() {
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);
  const isHrOrAdmin = [
    'ADMIN',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_MANAGER',
    'HR_PAYROLL_MANAGER',
  ].includes(user?.role);

  const [activeTab, setActiveTab] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [runningEngine, setRunningEngine] = useState(false);
  const [events, setEvents] = useState([]);
  const [settings, setSettings] = useState([]);
  const [customEvents, setCustomEvents] = useState([]);

  // Filters
  const [periodDays, setPeriodDays] = useState(30);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    title: '',
    eventDate: '',
    category: 'CUSTOM',
    description: '',
    isRecurring: true,
  });

  const [savingSettingCode, setSavingSettingCode] = useState(null);

  const tabs = useMemo(() => {
    const list = [
      { id: 'upcoming', label: 'Upcoming Celebrations', badge: events.length },
      { id: 'calendar', label: 'Event Timeline' },
    ];
    if (isHrOrAdmin) {
      list.push(
        { id: 'settings', label: 'Notification Settings & Templates' },
        { id: 'custom', label: 'Custom Events', badge: customEvents.length }
      );
    }
    return list;
  }, [events.length, customEvents.length, isHrOrAdmin]);

  const loadCelebrationsData = useCallback(async () => {
    setLoading(true);
    try {
      const [upRes, setRes, custRes] = await Promise.all([
        api.get('/celebrations/upcoming', { params: { days: periodDays } }).catch(() => ({ data: { data: { events: [] } } })),
        isHrOrAdmin ? api.get('/celebrations/settings').catch(() => ({ data: { data: { settings: [] } } })) : Promise.resolve({ data: { data: { settings: [] } } }),
        isHrOrAdmin ? api.get('/celebrations/custom-events').catch(() => ({ data: { data: { events: [] } } })) : Promise.resolve({ data: { data: { events: [] } } }),
      ]);

      setEvents(upRes.data?.data?.events || []);
      setSettings(setRes.data?.data?.settings || []);
      setCustomEvents(custRes.data?.data?.events || []);
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to load celebrations data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [periodDays, isHrOrAdmin, toast]);

  useEffect(() => {
    loadCelebrationsData();
  }, [loadCelebrationsData]);

  // KPIs
  const kpis = useMemo(() => {
    const todayCount = events.filter((e) => e.isToday).length;
    const bdayCount = events.filter((e) => e.eventTypeCode === 'BIRTHDAY').length;
    const annivCount = events.filter((e) => ['WORK_ANNIVERSARY', 'WEDDING_ANNIVERSARY'].includes(e.eventTypeCode)).length;
    const expiryCount = events.filter((e) => ['CONTRACT_EXPIRY', 'PROBATION_COMPLETION', 'CERTIFICATION_EXPIRY', 'LICENSE_EXPIRY'].includes(e.eventTypeCode)).length;
    return { todayCount, bdayCount, annivCount, expiryCount };
  }, [events]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const empName = (ev.employee?.name || '').toLowerCase();
        const evTitle = (ev.title || '').toLowerCase();
        const dept = (ev.employee?.department || '').toLowerCase();
        if (!empName.includes(q) && !evTitle.includes(q) && !dept.includes(q)) return false;
      }
      return true;
    });
  }, [events, categoryFilter, searchQuery]);

  async function handleRunEngine() {
    setRunningEngine(true);
    try {
      const res = await api.post('/celebrations/run-engine', {});
      const { notificationsDispatched = 0, skippedDuplicates = 0 } = res.data?.data || {};
      toast.show(
        `Celebration Engine ran successfully! ${notificationsDispatched} notifications dispatched (${skippedDuplicates} duplicates skipped).`,
        'success'
      );
      loadCelebrationsData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to run celebration engine.', 'error');
    } finally {
      setRunningEngine(false);
    }
  }

  async function handleUpdateSetting(settingCode, field, value) {
    setSavingSettingCode(settingCode);
    try {
      const current = settings.find((s) => s.eventTypeCode === settingCode) || {};
      const payload = {
        isEnabled: field === 'isEnabled' ? value : current.isEnabled,
        timingDays: field === 'timingDays' ? Number(value) : current.timingDays,
        notifyEmployee: field === 'notifyEmployee' ? value : current.notifyEmployee,
        notifyManager: field === 'notifyManager' ? value : current.notifyManager,
        notifyDepartment: field === 'notifyDepartment' ? value : current.notifyDepartment,
        notifyHr: field === 'notifyHr' ? value : current.notifyHr,
        visibility: field === 'visibility' ? value : current.visibility,
        messageTemplate: field === 'messageTemplate' ? value : current.messageTemplate,
        subjectTemplate: field === 'subjectTemplate' ? value : current.subjectTemplate,
      };

      const res = await api.put(`/celebrations/settings/${settingCode}`, payload);
      setSettings((prev) =>
        prev.map((s) => (s.eventTypeCode === settingCode ? res.data.data : s))
      );
      toast.show(`Updated settings for ${settingCode}.`, 'success');
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to update setting.', 'error');
    } finally {
      setSavingSettingCode(null);
    }
  }

  async function handleCreateCustomEvent(e) {
    e.preventDefault();
    try {
      await api.post('/celebrations/custom-events', customForm);
      toast.show('Custom event created successfully!', 'success');
      setIsCustomModalOpen(false);
      setCustomForm({ title: '', eventDate: '', category: 'CUSTOM', description: '', isRecurring: true });
      loadCelebrationsData();
    } catch (err) {
      toast.show(err.response?.data?.error?.message || 'Failed to create event.', 'error');
    }
  }

  function getCardVariant(ev) {
    if (ev.isToday) return 'today';
    if (ev.eventTypeCode === 'BIRTHDAY') return 'bday';
    if (ev.eventTypeCode === 'WORK_ANNIVERSARY') return 'anniv';
    return 'milestone';
  }

  function getEventIcon(code) {
    switch (code) {
      case 'BIRTHDAY':
        return '🎂';
      case 'WORK_ANNIVERSARY':
        return '🎉';
      case 'WEDDING_ANNIVERSARY':
        return '💍';
      case 'PROBATION_COMPLETION':
        return '🎓';
      case 'CONTRACT_EXPIRY':
        return '📜';
      case 'CERTIFICATION_EXPIRY':
      case 'LICENSE_EXPIRY':
        return '🛡️';
      default:
        return '✨';
    }
  }

  return (
    <div className="celebrations-page">
      {/* Header */}
      <div className="celebrations-page__header">
        <div>
          <h1 className="celebrations-page__title">Celebrations & Important Dates</h1>
          <p className="celebrations-page__subtitle">
            Celebrate employee birthdays, work anniversaries, service milestones, and important date alerts.
          </p>
        </div>
        <div className="celebrations-page__actions">
          {isHrOrAdmin && (
            <>
              <NeuButton
                variant="secondary"
                size="md"
                onClick={handleRunEngine}
                loading={runningEngine}
                icon="⚡"
              >
                Run Engine Now
              </NeuButton>
              <NeuButton
                variant="primary"
                size="md"
                onClick={() => setIsCustomModalOpen(true)}
                icon="+"
              >
                Add Custom Event
              </NeuButton>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="celebrations-page__kpis">
        <div className="celebrations-page__kpi-card">
          <div className="celebrations-page__kpi-icon celebrations-page__kpi-icon--today">
            🌟
          </div>
          <div className="celebrations-page__kpi-body">
            <span className="celebrations-page__kpi-value">{kpis.todayCount}</span>
            <span className="celebrations-page__kpi-label">Happening Today</span>
          </div>
        </div>

        <div className="celebrations-page__kpi-card">
          <div className="celebrations-page__kpi-icon celebrations-page__kpi-icon--bday">
            🎂
          </div>
          <div className="celebrations-page__kpi-body">
            <span className="celebrations-page__kpi-value">{kpis.bdayCount}</span>
            <span className="celebrations-page__kpi-label">Upcoming Birthdays ({periodDays}d)</span>
          </div>
        </div>

        <div className="celebrations-page__kpi-card">
          <div className="celebrations-page__kpi-icon celebrations-page__kpi-icon--anniv">
            🎉
          </div>
          <div className="celebrations-page__kpi-body">
            <span className="celebrations-page__kpi-value">{kpis.annivCount}</span>
            <span className="celebrations-page__kpi-label">Work Anniversaries ({periodDays}d)</span>
          </div>
        </div>

        <div className="celebrations-page__kpi-card">
          <div className="celebrations-page__kpi-icon celebrations-page__kpi-icon--expiry">
            ⏳
          </div>
          <div className="celebrations-page__kpi-body">
            <span className="celebrations-page__kpi-value">{kpis.expiryCount}</span>
            <span className="celebrations-page__kpi-label">Milestones & Expiries ({periodDays}d)</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <NeuTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} style={{ marginBottom: '1.5rem' }} />

      {/* Tab 1: Upcoming Celebrations Card Grid */}
      {activeTab === 'upcoming' && (
        <>
          {/* Controls / Filter Bar */}
          <div className="celebrations-page__controls">
            <div className="celebrations-page__filters">
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#64748b' }}>Period:</span>
              {[7, 30, 90, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`celebrations-page__filter-pill ${periodDays === d ? 'celebrations-page__filter-pill--active' : ''}`}
                  onClick={() => setPeriodDays(d)}
                >
                  {d === 365 ? 'All Year' : `${d} Days`}
                </button>
              ))}

              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#64748b', marginLeft: '0.5rem' }}>Category:</span>
              {['ALL', 'CELEBRATION', 'EMPLOYMENT', 'COMPLIANCE', 'CUSTOM'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`celebrations-page__filter-pill ${categoryFilter === cat ? 'celebrations-page__filter-pill--active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>

            <div className="celebrations-page__search">
              <NeuInput
                placeholder="Search employee or event..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                size="sm"
              />
            </div>
          </div>

          {loading ? (
            <div className="celebrations-page__grid">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <NeuCard key={i} style={{ padding: '1.25rem', height: '180px' }}>
                  <Skeleton height="30px" width="70%" style={{ marginBottom: '12px' }} />
                  <Skeleton height="20px" width="50%" style={{ marginBottom: '8px' }} />
                  <Skeleton height="40px" width="100%" />
                </NeuCard>
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <NeuCard>
              <EmptyState
                icon="🎉"
                title="No Upcoming Celebrations"
                description={`There are no celebrations or important dates scheduled within the next ${periodDays} days matching your filter.`}
              />
            </NeuCard>
          ) : (
            <div className="celebrations-page__grid">
              {filteredEvents.map((ev) => {
                const variant = getCardVariant(ev);
                const icon = getEventIcon(ev.eventTypeCode);
                const initials = ev.employee?.name
                  ? ev.employee.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
                  : 'EMP';

                return (
                  <div
                    key={ev.id}
                    className={`celebrations-page__card celebrations-page__card--${variant}`}
                  >
                    {ev.isToday && (
                      <div className="celebrations-page__card-banner">
                        <NeuBadge variant="warning">🎉 TODAY</NeuBadge>
                      </div>
                    )}

                    <div className="celebrations-page__card-header">
                      <div className="celebrations-page__avatar">{icon}</div>
                      <div>
                        <h4 className="celebrations-page__card-title">{ev.title}</h4>
                        <div className="celebrations-page__card-meta">
                          {ev.employee?.name} • {ev.employee?.department}
                        </div>
                      </div>
                    </div>

                    <div className="celebrations-page__card-body">
                      {ev.eventTypeCode === 'WORK_ANNIVERSARY' && (
                        <div>
                          <strong>{ev.details?.yearsOfService || 1} Year(s)</strong> of service at Paypeople!
                          {ev.details?.isMilestone && <span style={{ marginLeft: '6px' }}>🌟 Special Milestone</span>}
                        </div>
                      )}
                      {ev.eventTypeCode === 'BIRTHDAY' && (
                        <div>Wishing a joyful birthday celebration! 🎂</div>
                      )}
                      {ev.eventTypeCode === 'WEDDING_ANNIVERSARY' && (
                        <div>Happy Wedding Anniversary! 💍</div>
                      )}
                      {['CONTRACT_EXPIRY', 'PROBATION_COMPLETION', 'CERTIFICATION_EXPIRY'].includes(ev.eventTypeCode) && (
                        <div>Status: {ev.eventType} due for review.</div>
                      )}
                    </div>

                    <div className="celebrations-page__card-footer">
                      <div className="celebrations-page__date-badge">
                        <span>📅</span>
                        <span>{new Date(ev.eventDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                      </div>
                      <div
                        className={`celebrations-page__countdown celebrations-page__countdown--${
                          ev.daysUntil === 0 ? 'today' : ev.daysUntil <= 7 ? 'soon' : 'later'
                        }`}
                      >
                        {ev.daysUntil === 0
                          ? 'Today!'
                          : ev.daysUntil === 1
                          ? 'Tomorrow'
                          : `In ${ev.daysUntil} days`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Tab 2: Event Calendar / Timeline Register */}
      {activeTab === 'calendar' && (
        <div className="celebrations-page__table-wrapper">
          <table className="celebrations-page__table">
            <thead>
              <tr>
                <th>Event Type</th>
                <th>Employee</th>
                <th>Department</th>
                <th>Event Date</th>
                <th>Countdown</th>
                <th>Audience / Privacy</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem' }}>
                    No events registered.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <span style={{ marginRight: '8px' }}>{getEventIcon(ev.eventTypeCode)}</span>
                      <strong>{ev.eventType}</strong>
                    </td>
                    <td>
                      <div><strong>{ev.employee?.name}</strong></div>
                      <small style={{ color: '#64748b' }}>{ev.employee?.employeeCode}</small>
                    </td>
                    <td>{ev.employee?.department || '—'}</td>
                    <td>{new Date(ev.eventDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td>
                      <span
                        className={`celebrations-page__countdown celebrations-page__countdown--${
                          ev.daysUntil === 0 ? 'today' : ev.daysUntil <= 7 ? 'soon' : 'later'
                        }`}
                      >
                        {ev.daysUntil === 0 ? 'Today' : `${ev.daysUntil} days`}
                      </span>
                    </td>
                    <td>
                      <NeuBadge variant="info">
                        {ev.eventTypeCode === 'BIRTHDAY' ? 'Public' : 'Organization'}
                      </NeuBadge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Notification Settings & Message Templates (Admin/HR) */}
      {activeTab === 'settings' && isHrOrAdmin && (
        <div className="celebrations-page__settings-grid">
          {settings.map((s) => {
            const isSaving = savingSettingCode === s.eventTypeCode;
            return (
              <div key={s.eventTypeCode} className="celebrations-page__setting-card">
                <div className="celebrations-page__setting-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontSize: '1.5rem' }}>{getEventIcon(s.eventTypeCode)}</span>
                    <div>
                      <h4 className="celebrations-page__setting-title">{s.eventTypeCode.replace(/_/g, ' ')}</h4>
                      <small style={{ color: '#64748b' }}>Configure timing, recipients, and message template</small>
                    </div>
                  </div>
                  <NeuToggle
                    checked={s.isEnabled}
                    onChange={(checked) => handleUpdateSetting(s.eventTypeCode, 'isEnabled', checked)}
                    label={s.isEnabled ? 'Active' : 'Disabled'}
                  />
                </div>

                <div className="celebrations-page__setting-fields">
                  <div className="celebrations-page__form-group">
                    <label>Notification Timing</label>
                    <NeuSelect
                      value={String(s.timingDays ?? 0)}
                      onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'timingDays', e.target.value)}
                    >
                      <option value="0">On the day (0 days before)</option>
                      <option value="1">1 day in advance</option>
                      <option value="3">3 days in advance</option>
                      <option value="7">7 days in advance</option>
                    </NeuSelect>
                  </div>

                  <div className="celebrations-page__form-group">
                    <label>Privacy & Visibility</label>
                    <NeuSelect
                      value={s.visibility || 'PUBLIC'}
                      onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'visibility', e.target.value)}
                    >
                      <option value="PUBLIC">Public (All Organization Staff)</option>
                      <option value="DEPARTMENT_ONLY">Department Only</option>
                      <option value="PRIVATE">Private (Employee & Manager only)</option>
                    </NeuSelect>
                  </div>

                  <div className="celebrations-page__form-group">
                    <label>Target Audience</label>
                    <div className="celebrations-page__checkbox-group">
                      <label>
                        <input
                          type="checkbox"
                          checked={s.notifyEmployee}
                          onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'notifyEmployee', e.target.checked)}
                        />
                        Employee
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.notifyManager}
                          onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'notifyManager', e.target.checked)}
                        />
                        Manager
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.notifyDepartment}
                          onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'notifyDepartment', e.target.checked)}
                        />
                        Department
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.notifyHr}
                          onChange={(e) => handleUpdateSetting(s.eventTypeCode, 'notifyHr', e.target.checked)}
                        />
                        HR Team
                      </label>
                    </div>
                  </div>
                </div>

                <div className="celebrations-page__form-group">
                  <label>Celebration Message Template (Supports {'{employee_name}'}, {'{event_type}'}, {'{years_of_service}'})</label>
                  <textarea
                    className="celebrations-page__textarea"
                    defaultValue={s.messageTemplate || ''}
                    onBlur={(e) => {
                      if (e.target.value !== s.messageTemplate) {
                        handleUpdateSetting(s.eventTypeCode, 'messageTemplate', e.target.value);
                      }
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 4: Custom Events */}
      {activeTab === 'custom' && isHrOrAdmin && (
        <div className="celebrations-page__table-wrapper">
          <table className="celebrations-page__table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Date</th>
                <th>Recurring</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {customEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '2rem' }}>
                    No custom events created yet. Click "Add Custom Event" to schedule company-wide dates.
                  </td>
                </tr>
              ) : (
                customEvents.map((ce) => (
                  <tr key={ce.id}>
                    <td><strong>{ce.title}</strong></td>
                    <td><NeuBadge variant="info">{ce.category}</NeuBadge></td>
                    <td>{new Date(ce.eventDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td>{ce.isRecurring ? 'Yes (Annual)' : 'One-time'}</td>
                    <td>{ce.description || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Add Custom Event */}
      <NeuModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        title="Schedule Custom Event"
        subtitle="Create organization milestones or special date recognitions"
      >
        <form onSubmit={handleCreateCustomEvent} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="celebrations-page__form-group">
            <label>Event Title *</label>
            <NeuInput
              placeholder="e.g. Founders Day Celebration, PMP Certification Renewal"
              value={customForm.title}
              onChange={(e) => setCustomForm({ ...customForm, title: e.target.value })}
              required
            />
          </div>

          <div className="celebrations-page__form-group">
            <label>Event Date *</label>
            <NeuInput
              type="date"
              value={customForm.eventDate}
              onChange={(e) => setCustomForm({ ...customForm, eventDate: e.target.value })}
              required
            />
          </div>

          <div className="celebrations-page__form-group">
            <label>Category</label>
            <NeuSelect
              value={customForm.category}
              onChange={(e) => setCustomForm({ ...customForm, category: e.target.value })}
            >
              <option value="CUSTOM">Custom Organization Milestone</option>
              <option value="COMPLIANCE">Compliance / License Expiry</option>
              <option value="EMPLOYMENT">Employment / Contract Date</option>
            </NeuSelect>
          </div>

          <div className="celebrations-page__form-group">
            <label>Description / Notes</label>
            <textarea
              className="celebrations-page__textarea"
              placeholder="Optional notes or instructions for this event..."
              value={customForm.description}
              onChange={(e) => setCustomForm({ ...customForm, description: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <NeuButton variant="ghost" onClick={() => setIsCustomModalOpen(false)}>
              Cancel
            </NeuButton>
            <NeuButton type="submit" variant="primary">
              Create Event
            </NeuButton>
          </div>
        </form>
      </NeuModal>
    </div>
  );
}
