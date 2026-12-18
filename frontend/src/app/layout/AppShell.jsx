import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  LayoutDashboard,
  UserCircle,
  Users,
  FileSignature,
  CalendarClock,
  CalendarCheck,
  Palmtree,
  Award,
  PartyPopper,
  FileSpreadsheet,
  CreditCard,
  SlidersHorizontal,
  Receipt,
  Banknote,
  BarChart3,
  BookOpenCheck,
  Building2,
  Palette,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Bell,
  ChevronDown,
  Lock,
  LogOut,
  Phone,
  Check,
} from 'lucide-react';
import { logoutSuccess, setCredentials } from '../../store/slices/authSlice.js';
import { useModules } from '../../hooks/useModules.js';
import { api } from '../../lib/api.js';
import { queryClient } from '../../lib/query-client.js';
import { consumeReturnPath } from '../../lib/navigation.js';
import logo from '../../assets/paypeople-logo.png';
import './AppShell.scss';

// ─── Structured Sidebar Navigation Groups ─────────────────────────────────────
const NAV_SECTIONS = [
  {
    id: 'overview',
    title: 'Overview',
    items: [
      {
        to: '/dashboard',
        label: 'Dashboard',
        moduleId: 'dashboard',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: LayoutDashboard,
      },
      {
        to: '/profile',
        label: 'My Profile',
        moduleId: 'employees',
        roles: ['EMPLOYEE', 'MANAGER'],
        Icon: UserCircle,
      },
    ],
  },
  {
    id: 'workforce',
    title: 'Workforce',
    items: [
      {
        to: '/employees',
        label: 'Employees',
        moduleId: 'employees',
        roles: ['MANAGER', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Users,
      },
      {
        to: '/contracts',
        label: 'Contracts',
        moduleId: 'contracts',
        roles: ['HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: FileSignature,
      },
      {
        to: '/schedules',
        label: 'Schedules',
        moduleId: 'schedules',
        roles: ['HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: CalendarClock,
      },
    ],
  },
  {
    id: 'time-growth',
    title: 'Time & Growth',
    items: [
      {
        to: '/attendance',
        label: 'Attendance',
        moduleId: 'attendance',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: CalendarCheck,
      },
      {
        to: '/timeoff',
        label: 'Time Off',
        moduleId: 'timeoff',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Palmtree,
      },
      {
        to: '/performance',
        label: 'Performance',
        moduleId: 'performance',
        hrmsFlag: 'performanceReviewEnabled',
        roles: ['EMPLOYEE', 'MANAGER', 'HR_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Award,
      },
      {
        to: '/celebrations',
        label: 'Celebrations',
        moduleId: 'celebrations',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: PartyPopper,
      },
    ],
  },
  {
    id: 'payroll-claims',
    title: 'Payroll & Claims',
    items: [
      {
        to: '/my-payslips',
        label: 'My Payslips',
        moduleId: 'payroll',
        requiresEmployeeOrSelfRole: true,
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: FileSpreadsheet,
      },
      {
        to: '/payruns',
        label: 'Payruns',
        moduleId: 'payroll',
        roles: ['ACCOUNTANT', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: CreditCard,
      },
      {
        to: '/salary-config',
        label: 'Salary Config',
        moduleId: 'payroll',
        roles: ['HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: SlidersHorizontal,
      },
      {
        to: '/reimbursements',
        label: 'Reimbursements',
        moduleId: 'reimbursements',
        roles: ['EMPLOYEE', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Receipt,
      },
      {
        to: '/advances',
        label: 'Advances',
        moduleId: 'advances',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Banknote,
      },
      {
        to: '/reports',
        label: 'Reports',
        moduleId: 'reports',
        roles: ['ACCOUNTANT', 'HR_PAYROLL_USER', 'HR_PAYROLL_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: BarChart3,
      },
    ],
  },
  {
    id: 'administration',
    title: 'Governance & Admin',
    items: [
      {
        to: '/policies',
        label: 'Policies',
        moduleId: 'policies',
        hrmsFlag: 'companyPoliciesEnabled',
        roles: ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER', 'ORG_ADMIN', 'ORG_OWNER', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: BookOpenCheck,
      },
      {
        to: '/organizations',
        label: 'Organization',
        sysAdminLabel: 'Organizations',
        roles: ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Building2,
      },
      {
        to: '/settings/customization',
        label: 'Customization',
        roles: ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: Palette,
      },
      {
        to: '/admin',
        label: 'User Access',
        roles: ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'],
        Icon: ShieldCheck,
      },
    ],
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

const SIDEBAR_STORAGE_KEY = 'paypeople:sidebar_collapsed';

// ─── AppShell ─────────────────────────────────────────────────────────────────
export default function AppShell() {
  const user = useSelector((s) => s.auth.user);
  const organizations = useSelector((s) => s.auth.organizations) || [];
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState(null);
  const orgMenuRef = useRef(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const notifRef = useRef(null);

  const { isModuleEnabled, isHrmsEnabled, organization } = useModules();
  const isNotificationsEnabled = isModuleEnabled('notifications');

  // Persist collapsed preference
  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {}
      return next;
    });
  };

  // Close mobile drawer when route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Filter Nav Sections according to user role, employee linkage, and enabled modules
  const visibleSections = useMemo(() => {
    const userRole = user?.role || 'EMPLOYEE';
    const isSysAdmin = userRole === 'ADMIN' || userRole === 'SYSTEM_ADMIN';
    const isOrgAdmin = userRole === 'ORG_ADMIN' || userRole === 'ORG_OWNER';
    const hasEmployeeRecord = Boolean(user?.employee_id);
    const isSelfServiceRole = userRole === 'EMPLOYEE' || userRole === 'MANAGER';

    return NAV_SECTIONS.map((section) => {
      const items = section.items
        .filter((item) => {
          const roleAllowed =
            isSysAdmin ||
            (isOrgAdmin && (item.roles.includes('ORG_OWNER') || item.roles.includes('ORG_ADMIN'))) ||
            item.roles.includes(userRole);

          if (!roleAllowed) return false;

          if (item.requiresEmployeeOrSelfRole && !isSelfServiceRole && !hasEmployeeRecord) {
            return false;
          }

          if (item.moduleId && !isSysAdmin) {
            if (!isModuleEnabled(item.moduleId)) return false;
          }
          if (item.hrmsFlag && !isSysAdmin && !isHrmsEnabled(item.hrmsFlag)) {
            return false;
          }

          return true;
        })
        .map((item) => ({
          ...item,
          label: isSysAdmin && item.sysAdminLabel ? item.sysAdminLabel : item.label,
        }));

      return { ...section, items };
    }).filter((section) => section.items.length > 0);
  }, [user?.role, user?.employee_id, organization?.modules, organization?.settings, isModuleEnabled, isHrmsEnabled]);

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
      if (orgMenuRef.current && !orgMenuRef.current.contains(e.target)) {
        setOrgMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleSwitchOrganization(targetOrgId) {
    if (!targetOrgId || targetOrgId === organization?.id) {
      setOrgMenuOpen(false);
      return;
    }
    setSwitchingOrgId(targetOrgId);
    try {
      const res = await api.post('/auth/switch-organization', { organizationId: targetOrgId });
      if (res?.data?.data?.user) {
        dispatch(setCredentials(res.data.data));
        queryClient.invalidateQueries();
        setOrgMenuOpen(false);
      }
    } catch (_) {
      // ignore
    } finally {
      setSwitchingOrgId(null);
    }
  }

  async function handleLogout() {
    try {
      await api.post('/auth/logout');
    } catch (_) {
      // ignore errors — always clear client state
    }
    consumeReturnPath('/dashboard');
    queryClient.clear();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('paypeople:clear-offline-cache'));
    }
    dispatch(logoutSuccess());
    navigate('/login', { replace: true });
  }

  const displayName = user?.full_name || '—';
  const displayEmail = user?.email || '—';
  const displayRole = formatRole(user?.role);
  const isAnyAdmin = ['ADMIN', 'SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN'].includes(user?.role);
  const orgLogoUrl = organization?.logo_url || organization?.logoUrl || null;

  return (
    <div className={`shell ${collapsed ? 'shell--collapsed' : ''} ${mobileOpen ? 'shell--mobile-open' : ''}`}>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Structured Sidebar ── */}
      <aside className="sidebar" aria-label="Main navigation">
        {/* Brand Header + Collapse Toggle */}
        <div className="sidebar__brand">
          <NavLink to="/dashboard" className="sidebar__brand-link" title="Paypeople Dashboard">
            <div className="sidebar__brand-logo">
              <img src={logo} alt="Paypeople" />
            </div>
            {!collapsed && (
              <div className="sidebar__brand-text">
                <span className="sidebar__brand-name">Paypeople</span>
                <span className="sidebar__brand-sub">HRMS &amp; Payroll</span>
              </div>
            )}
          </NavLink>

          <button
            type="button"
            className="sidebar__collapse-btn sidebar__collapse-btn--desktop"
            onClick={toggleCollapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>

          <button
            type="button"
            className="sidebar__collapse-btn sidebar__collapse-btn--mobile"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={17} />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="sidebar__nav">
          {visibleSections.map((section, sectionIdx) => (
            <div key={section.id} className="sidebar__section">
              {!collapsed ? (
                <div className="sidebar__section-title">{section.title}</div>
              ) : (
                sectionIdx > 0 && <div className="sidebar__section-divider" aria-hidden="true" />
              )}

              <div className="sidebar__section-items">
                {section.items.map(({ to, label, Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/dashboard'}
                    className={({ isActive }) =>
                      `sidebar__nav-item${isActive ? ' sidebar__nav-item--active' : ''}`
                    }
                    title={collapsed ? label : undefined}
                  >
                    <span className="sidebar__nav-icon">
                      <Icon size={18} strokeWidth={1.85} />
                    </span>
                    {!collapsed && <span className="sidebar__nav-label">{label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer User Card */}
        <div className="sidebar__footer">
          <div
            className="sidebar__user-card"
            onClick={() => navigate('/profile')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate('/profile');
            }}
            title={collapsed ? `${displayName} (${displayRole})` : 'Open My Profile'}
          >
            <div className="sidebar__user-avatar">{initials(displayName)}</div>
            {!collapsed && (
              <div className="sidebar__user-info">
                <span className="sidebar__user-name">{displayName}</span>
                <span className="sidebar__user-role">{displayRole}</span>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              className="sidebar__user-logout"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          )}
        </div>
      </aside>

      {/* ── Main area ── */}
      <div className="shell__main">
        {/* Dash Navbar */}
        <header className="dash-navbar">
          <div className="dash-navbar__left">
            <button
              type="button"
              className="dash-navbar__mobile-trigger"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={19} />
            </button>

            {organizations.length > 1 ? (
              <div className="org-switcher-wrap" ref={orgMenuRef}>
                <button
                  type="button"
                  className={`org-indicator-pill org-indicator-pill--link ${orgMenuOpen ? 'org-indicator-pill--open' : ''}`}
                  onClick={() => setOrgMenuOpen((v) => !v)}
                  title="Switch Active Organisation"
                  aria-expanded={orgMenuOpen}
                >
                  {orgLogoUrl ? (
                    <img src={orgLogoUrl} alt="" className="org-indicator-pill__logo" />
                  ) : (
                    <Building2 size={15} className="org-indicator-pill__icon" />
                  )}
                  <span className="org-indicator-pill__name">{organization?.name || 'Paypeople Workspace'}</span>
                  <ChevronDown size={13} className="org-indicator-pill__chevron" />
                </button>

                {orgMenuOpen && (
                  <div className="org-switcher-dropdown" role="menu">
                    <div className="org-switcher-dropdown__header">
                      Switch Organisation ({organizations.length})
                    </div>
                    <div className="org-switcher-dropdown__list">
                      {organizations.map((orgItem) => {
                        const isActive = orgItem.id === organization?.id;
                        return (
                          <button
                            key={orgItem.id}
                            type="button"
                            className={`org-switcher-dropdown__item ${isActive ? 'org-switcher-dropdown__item--active' : ''}`}
                            onClick={() => handleSwitchOrganization(orgItem.id)}
                            disabled={Boolean(switchingOrgId)}
                            role="menuitem"
                          >
                            <div className="org-switcher-dropdown__item-left">
                              {orgItem.logo_url ? (
                                <img src={orgItem.logo_url} alt="" className="org-switcher-dropdown__item-logo" />
                              ) : (
                                <div className="org-switcher-dropdown__item-avatar">
                                  {(orgItem.name || 'O').charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="org-switcher-dropdown__item-name">{orgItem.name}</div>
                                <div className="org-switcher-dropdown__item-meta">
                                  {orgItem.code} &bull; {formatRole(orgItem.role)}
                                </div>
                              </div>
                            </div>
                            {isActive && <Check size={14} className="org-switcher-dropdown__check" />}
                          </button>
                        );
                      })}
                    </div>
                    {isAnyAdmin && (
                      <button
                        type="button"
                        className="org-switcher-dropdown__footer"
                        onClick={() => {
                          setOrgMenuOpen(false);
                          navigate('/organizations');
                        }}
                      >
                        <Building2 size={14} />
                        <span>Manage Organisation Settings</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : isAnyAdmin ? (
              <NavLink to="/organizations" className="org-indicator-pill org-indicator-pill--link" title="View & edit Organization details">
                {orgLogoUrl ? (
                  <img src={orgLogoUrl} alt="" className="org-indicator-pill__logo" />
                ) : (
                  <Building2 size={15} className="org-indicator-pill__icon" />
                )}
                <span className="org-indicator-pill__name">{organization?.name || 'Paypeople Workspace'}</span>
              </NavLink>
            ) : (
              <div className="org-indicator-pill">
                {orgLogoUrl ? (
                  <img src={orgLogoUrl} alt="" className="org-indicator-pill__logo" />
                ) : (
                  <Building2 size={15} className="org-indicator-pill__icon" />
                )}
                <span className="org-indicator-pill__name">{organization?.name || 'Paypeople Workspace'}</span>
              </div>
            )}
          </div>

          <div className="dash-navbar__right">
            {/* Notification Bell */}
            {isNotificationsEnabled && (
              <div style={{ position: 'relative' }} ref={notifRef}>
                <button
                  className="dash-navbar__notif-btn"
                  onClick={() => setNotifOpen((v) => !v)}
                  title="Notifications"
                  aria-label="View notifications"
                >
                  <Bell size={18} />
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
                <ChevronDown
                  size={14}
                  strokeWidth={2.5}
                  className={`dash-navbar__chevron ${menuOpen ? 'dash-navbar__chevron--open' : ''}`}
                />
              </button>

              {/* Floating Dropdown Menu */}
              {menuOpen && (
                <div className="dash-navbar__dropdown" role="menu">
                  <div className="dash-navbar__dropdown-header">
                    <div className="dash-navbar__dropdown-name">{displayName}</div>
                    <div className="dash-navbar__dropdown-email">{displayEmail}</div>
                  </div>

                  <div className="dash-navbar__dropdown-divider" />

                  <div className="dash-navbar__dropdown-role-row">
                    <span className="dash-navbar__dropdown-role-label">Role:</span>
                    <span className="dash-navbar__dropdown-role-value">{displayRole}</span>
                  </div>

                  <div className="dash-navbar__dropdown-divider" />

                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile');
                    }}
                    role="menuitem"
                  >
                    <UserCircle size={16} />
                    <span>My Profile</span>
                  </button>

                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile?tab=appearance');
                    }}
                    role="menuitem"
                  >
                    <Palette size={16} />
                    <span>Theme &amp; Appearance</span>
                  </button>

                  <button
                    className="dash-navbar__dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile?tab=security');
                    }}
                    role="menuitem"
                  >
                    <Lock size={16} />
                    <span>Change Password</span>
                  </button>

                  {isAnyAdmin && (
                    <button
                      className="dash-navbar__dropdown-item"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/organizations');
                      }}
                      role="menuitem"
                    >
                      <Building2 size={16} />
                      <span>Organization Details</span>
                    </button>
                  )}

                  <a
                    className="dash-navbar__dropdown-item"
                    href="https://wa.me/919898243002"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    title="Contact Hiren Soni on WhatsApp (+91 9898243002)"
                    style={{ textDecoration: 'none' }}
                  >
                    <Phone size={16} style={{ color: '#16a34a' }} />
                    <span>Support: Hiren Soni</span>
                  </a>

                  <div className="dash-navbar__dropdown-divider" />

                  <button
                    className="dash-navbar__dropdown-logout"
                    onClick={() => {
                      setMenuOpen(false);
                      handleLogout();
                    }}
                    role="menuitem"
                  >
                    <LogOut size={16} />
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
