import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logoutSuccess } from '../../store/slices/authSlice.js';
import { useModules } from '../../hooks/useModules.js';
import { api } from '../../lib/api.js';
import logo from '../../assets/paypeople-logo.png';
import './AppShell.scss';

// ─── Nav items with Role Access & Module definitions ────────────────────────
const ALL_NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    moduleId: 'dashboard',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    to: '/profile',
    label: 'My Profile',
    moduleId: 'employees',
    roles: ['EMPLOYEE', 'MANAGER'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    to: '/employees',
    label: 'Employees',
    moduleId: 'employees',
    roles: ['MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    to: '/attendance',
    label: 'Attendance',
    moduleId: 'attendance',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
        <circle cx="12" cy="16" r="1" />
      </svg>
    ),
  },
  {
    to: '/timeoff',
    label: 'Time Off',
    moduleId: 'timeoff',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.73a16 16 0 0 0 6 6l.92-.92a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    ),
  },
  {
    to: '/celebrations',
    label: 'Celebrations',
    moduleId: 'celebrations',
    roles: ['EMPLOYEE', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 12v10H4V12" />
        <path d="M2 7h20v5H2z" />
        <path d="M12 22V7" />
        <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
        <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
      </svg>
    ),
  },
  {
    to: '/reimbursements',
    label: 'Reimbursements',
    moduleId: 'reimbursements',
    roles: ['EMPLOYEE', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
        <path d="M7 15h2" /><path d="M13 15h4" />
      </svg>
    ),
  },
  {
    to: '/advances',
    label: 'Advances',
    moduleId: 'advances',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
        <line x1="12" y1="6" x2="12" y2="8" />
        <line x1="12" y1="16" x2="12" y2="18" />
      </svg>
    ),
  },
  {
    to: '/performance',
    label: 'Performance',
    moduleId: 'performance',
    hrmsFlag: 'performanceReviewEnabled',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="7" />
        <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
      </svg>
    ),
  },
  {
    to: '/policies',
    label: 'Policies',
    moduleId: 'policies',
    hrmsFlag: 'companyPoliciesEnabled',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    ),
  },
  {
    to: '/contracts',
    label: 'Contracts',
    moduleId: 'contracts',
    roles: ['HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  {
    to: '/schedules',
    label: 'Schedules',
    moduleId: 'schedules',
    roles: ['HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },
  {
    to: '/payruns',
    label: 'Payruns',
    moduleId: 'payroll',
    roles: ['HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 1 0 0 7h5a3.5 3.5 0 1 1 0 7H6" />
      </svg>
    ),
  },
  {
    to: '/salary-config',
    label: 'Salary Config',
    moduleId: 'payroll',
    roles: ['HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
      </svg>
    ),
  },
  {
    to: '/reports',
    label: 'Reports',
    moduleId: 'reports',
    roles: ['HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="20" x2="12" y2="10" /><line x1="18" y1="20" x2="18" y2="4" /><line x1="6" y1="20" x2="6" y2="16" />
      </svg>
    ),
  },
  {
    to: '/settings/customization',
    label: 'Customization',
    roles: ['ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
  {
    to: '/organizations',
    label: 'Organizations',
    roles: ['ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    to: '/admin',
    label: 'User Access',
    roles: ['ADMIN', 'SYSTEM_ADMIN'],
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function initials(name) {
  if (!name) return 'U';
  return name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}

function formatRole(role) {
  if (!role) return 'HR Payroll Manager';
  return role
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

// ─── AppShell ─────────────────────────────────────────────────────────────────
export default function AppShell() {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const notifRef = useRef(null);

  const { isModuleEnabled, isHrmsEnabled, organization } = useModules();
  const isNotificationsEnabled = isModuleEnabled('notifications');

  // Filter Nav Items according to user role AND enabled modules
  const allowedNavItems = useMemo(() => {
    const userRole = user?.role || 'EMPLOYEE';
    const isSysAdmin = userRole === 'ADMIN' || userRole === 'SYSTEM_ADMIN';
    const isOrgAdmin = userRole === 'ORG_ADMIN';

    return ALL_NAV_ITEMS.filter((item) => {
      // 1. Role verification
      const roleAllowed =
        isSysAdmin ||
        (isOrgAdmin && (item.roles.includes('ADMIN') || item.roles.includes('ORG_ADMIN'))) ||
        item.roles.includes(userRole);

      if (!roleAllowed) return false;

      // 2. Module & HRMS feature flag verification
      if (item.moduleId && !isSysAdmin) {
        if (!isModuleEnabled(item.moduleId)) return false;
      }
      if (item.hrmsFlag && !isSysAdmin && !isHrmsEnabled(item.hrmsFlag)) {
        return false;
      }

      return true;
    });
  }, [user?.role, organization?.modules, organization?.settings, isModuleEnabled, isHrmsEnabled]);

  // Load live notifications
  useEffect(() => {
    if (!isNotificationsEnabled) return;
    let isMounted = true;
    async function loadNotifications() {
      try {
        const res = await api.get('/notifications').catch(() => null);
        if (res?.data?.data && isMounted) {
          setNotifications(res.data.data);
        }
      } catch (_) {}
    }
    loadNotifications();
    const interval = setInterval(loadNotifications, 45000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isNotificationsEnabled]);

  async function handleMarkAllRead() {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (_) {}
  }

  async function handleNotificationClick(notif) {
    try {
      if (!notif.isRead) {
        await api.put(`/notifications/${notif.id}/read`);
        setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      }
      setNotifOpen(false);
      if (notif.link) {
        navigate(notif.link);
      }
    } catch (_) {}
  }

  // Close dropdowns on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleLogout() {
    try {
      await api.post('/auth/logout');
    } catch (_) {
      // ignore errors — always clear client state
    }
    dispatch(logoutSuccess());
    navigate('/login', { replace: true });
  }

  const displayName = user?.full_name || '—';
  const displayEmail = user?.email || '—';
  const displayRole = formatRole(user?.role);
  const isAnyAdmin = user?.role === 'ADMIN' || user?.role === 'SYSTEM_ADMIN' || user?.role === 'ORG_ADMIN';

  return (
    <div className={`shell ${collapsed ? 'shell--collapsed' : ''}`}>

      {/* ── Sidebar ── */}
      <aside className="sidebar">
        {/* Brand */}
        <div className="sidebar__brand">
          <div className="sidebar__brand-logo">
            <img src={logo} alt="Paypeople" />
          </div>
          {!collapsed && <span className="sidebar__brand-name">Paypeople</span>}
        </div>

        {/* Nav */}
        <nav className="sidebar__nav">
          {allowedNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/dashboard'}
              className={({ isActive }) =>
                `sidebar__nav-item${isActive ? ' sidebar__nav-item--active' : ''}`
              }
              title={collapsed ? item.label : undefined}
            >
              <span className="sidebar__nav-icon">{item.icon}</span>
              {!collapsed && <span className="sidebar__nav-label">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="sidebar__footer">
          <button
            className="sidebar__collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {collapsed
                ? <polyline points="9 18 15 12 9 6" />
                : <polyline points="15 18 9 12 15 6" />
              }
            </svg>
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div className="shell__main">
        {/* Dash Navbar */}
        <header className="dash-navbar">
          <div className="dash-navbar__left">
            {isAnyAdmin ? (
              <NavLink to="/organizations" className="org-indicator-pill org-indicator-pill--link" title="Click to view & edit Organization details">
                <span className="org-indicator-pill__icon">🏢</span>
                <span className="org-indicator-pill__name">{organization?.name || 'Paypeople Global Corp'}</span>
                <span className="org-indicator-pill__code">{organization?.code || 'ORG'}</span>
              </NavLink>
            ) : (
              <div className="org-indicator-pill">
                <span className="org-indicator-pill__icon">🏢</span>
                <span className="org-indicator-pill__name">{organization?.name || 'Paypeople Global Corp'}</span>
                <span className="org-indicator-pill__code">{organization?.code || 'ORG'}</span>
              </div>
            )}
          </div>

          <div className="dash-navbar__right">
            {isAnyAdmin && (
              <NavLink to="/settings/customization" className="dash-navbar__quick-link" title="Open Customization Center">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <span>Customize</span>
              </NavLink>
            )}

            {/* Notification Bell */}
            {isNotificationsEnabled && (
              <div style={{ position: 'relative' }} ref={notifRef}>
                <button
                  className="dash-navbar__notif-btn"
                  onClick={() => setNotifOpen((v) => !v)}
                  title="Notifications"
                  aria-label="View notifications"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {notifications.some((n) => !n.isRead) && <span className="dash-navbar__notif-dot" />}
                </button>

                {notifOpen && (
                  <div className="notif-dropdown">
                    <div className="notif-dropdown__header">
                      <h4 className="notif-dropdown__title">Notifications</h4>
                      {notifications.some((n) => !n.isRead) && (
                        <button className="notif-dropdown__mark-all" onClick={handleMarkAllRead}>
                          Mark all as read
                        </button>
                      )}
                    </div>
                    <div className="notif-dropdown__list">
                      {notifications.length === 0 ? (
                        <div className="notif-dropdown__empty">No notifications</div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`notif-dropdown__item ${!n.isRead ? 'notif-dropdown__item--unread' : ''}`}
                            onClick={() => handleNotificationClick(n)}
                          >
                            <div className="notif-dropdown__item-title">{n.title}</div>
                            <div className="notif-dropdown__item-msg">{n.message}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Profile Pill & Dropdown */}
            <div className="dash-navbar__profile-wrap" ref={menuRef}>
              <button
                className={`dash-navbar__profile-pill ${menuOpen ? 'dash-navbar__profile-pill--open' : ''}`}
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="true"
              >
                <div className="dash-navbar__avatar">
                  {initials(displayName)}
                </div>
                <div className="dash-navbar__profile-text">
                  <span className="dash-navbar__profile-name">{displayName}</span>
                  <span className="dash-navbar__profile-role">{displayRole}</span>
                </div>
                <svg
                  className={`dash-navbar__chevron ${menuOpen ? 'dash-navbar__chevron--open' : ''}`}
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {/* Floating Dropdown Menu */}
              {menuOpen && (
                <div className="dash-navbar__dropdown" role="menu">
                  {/* Top user header */}
                  <div className="dash-navbar__dropdown-header">
                    <div className="dash-navbar__dropdown-name">{displayName}</div>
                    <div className="dash-navbar__dropdown-email">{displayEmail}</div>
                  </div>

                  <div className="dash-navbar__dropdown-divider" />

                  {/* Role row */}
                  <div className="dash-navbar__dropdown-role-row">
                    <span className="dash-navbar__dropdown-role-label">Role:</span>
                    <span className="dash-navbar__dropdown-role-value">{displayRole}</span>
                  </div>

                  <div className="dash-navbar__dropdown-divider" />

                  {/* My Profile */}
                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile');
                    }}
                    role="menuitem"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span>My Profile</span>
                  </button>

                  {/* Appearance & Theme */}
                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile?tab=appearance');
                    }}
                    role="menuitem"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                    </svg>
                    <span>Theme &amp; Appearance</span>
                  </button>

                  {/* Change Password */}
                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile?tab=security');
                    }}
                    role="menuitem"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <span>Change Password</span>
                  </button>

                  {/* Organization Settings (Admins) */}
                  {isAnyAdmin && (
                    <button
                      className="dash-navbar__dropdown-item"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/organizations');
                      }}
                      role="menuitem"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                        <polyline points="9 22 9 12 15 12 15 22" />
                      </svg>
                      <span>Organization Details</span>
                    </button>
                  )}

                  {/* Support & Contact */}
                  <a
                    className="dash-navbar__dropdown-item"
                    href="https://wa.me/919898243002"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    title="Contact Hiren Soni on WhatsApp (+91 9898243002)"
                    style={{ textDecoration: 'none' }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#16a34a' }}>
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.73a16 16 0 0 0 6 6l.92-.92a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                    <span>Support: Hiren Soni</span>
                  </a>

                  <div className="dash-navbar__dropdown-divider" />

                  {/* Sign out row */}
                  <button
                    className="dash-navbar__dropdown-logout"
                    onClick={() => {
                      setMenuOpen(false);
                      handleLogout();
                    }}
                    role="menuitem"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="shell__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
