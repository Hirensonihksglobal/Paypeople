import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import LandingPage from '../features/landing/pages/LandingPage.jsx';
import AppShell from './layout/AppShell.jsx';
import RequireAuth from './guards/RequireAuth.jsx';
import RequireRole from './guards/RequireRole.jsx';
import RequireModule from './guards/RequireModule.jsx';
import LoginPage from '../features/auth/pages/LoginPage.jsx';
import RegisterPage from '../features/auth/pages/RegisterPage.jsx';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx';
import AcceptInvitePage from '../features/auth/pages/AcceptInvitePage.jsx';

// ─── Code-Split Route Components (Instant initial load & code-splitting) ──────
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage.jsx'));
const EmployeesPage = lazy(() => import('../features/employees/pages/EmployeesPage.jsx'));
const EmployeeProfilePage = lazy(() => import('../features/employees/pages/EmployeeProfilePage.jsx'));
const MyProfilePage = lazy(() => import('../features/profile/pages/MyProfilePage.jsx'));
const ContractsPage = lazy(() => import('../features/contracts/pages/ContractsPage.jsx'));
const SchedulesPage = lazy(() => import('../features/schedules/pages/SchedulesPage.jsx'));
const AttendancePage = lazy(() => import('../features/attendance/pages/AttendancePage.jsx'));
const TimeOffPage = lazy(() => import('../features/timeoff/pages/TimeOffPage.jsx'));
const PayrunsPage = lazy(() => import('../features/payroll-run/pages/PayrunsPage.jsx'));
const PayslipDetailPage = lazy(() => import('../features/payroll-run/pages/PayslipDetailPage.jsx'));
const MyPayslipsPage = lazy(() => import('../features/payroll-run/pages/MyPayslipsPage.jsx'));
const ReportsPage = lazy(() => import('../features/reports/pages/ReportsPage.jsx'));
const SalaryConfigPage = lazy(() => import('../features/payroll-config/pages/SalaryConfigPage.jsx'));
const AdminPage = lazy(() => import('../features/admin/pages/AdminPage.jsx'));
const CustomizationPage = lazy(() => import('../features/customization/pages/CustomizationPage.jsx'));
const OrganizationsPage = lazy(() => import('../features/organizations/pages/OrganizationsPage.jsx'));
const CelebrationsPage = lazy(() => import('../features/celebrations/pages/CelebrationsPage.jsx'));
const ReimbursementsPage = lazy(() => import('../features/reimbursements/pages/ReimbursementsPage.jsx'));
const AdvancesPage = lazy(() => import('../features/advances/pages/AdvancesPage.jsx'));
const PerformancePage = lazy(() => import('../features/performance/pages/PerformancePage.jsx'));
const PoliciesPage = lazy(() => import('../features/policies/pages/PoliciesPage.jsx'));

// Role Groups
const ALL_ADMIN_ROLES = ['SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'ADMIN'];
const HR_AND_PAYROLL_ROLES = ['SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'MANAGER'];
const PAYROLL_ROLES = ['SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'ACCOUNTANT'];

// Lightweight layout-preserving loader bar (keeps AppShell mounted without flicker)
function RouteLoadingFallback() {
  return (
    <div
      style={{
        width: '100%',
        height: '3px',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 99999,
        background: 'linear-gradient(90deg, var(--primary, #2357fe) 0%, #38bdf8 50%, var(--primary, #2357fe) 100%)',
        backgroundSize: '200% 100%',
        animation: 'routeShimmer 1s infinite linear',
      }}
    >
      <style>{`
        @keyframes routeShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}

function CatchAllRoute() {
  const user = useSelector((s) => s.auth.user);
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function Router() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/session-expired" element={<LoginPage defaultSessionExpired />} />

        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            {/* Dashboard — all authenticated roles */}
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* User Profile — dedicated modern SaaS settings */}
            <Route path="/profile" element={<MyProfilePage />} />
            <Route path="/employees/:id" element={<EmployeeProfilePage />} />

            {/* Time Off — module gated */}
            <Route element={<RequireModule moduleId="timeoff" />}>
              <Route path="/timeoff" element={<TimeOffPage />} />
            </Route>

            {/* Attendance — module gated */}
            <Route element={<RequireModule moduleId="attendance" />}>
              <Route path="/attendance" element={<AttendancePage />} />
            </Route>

            {/* Celebrations & Important Dates — module gated */}
            <Route element={<RequireModule moduleId="celebrations" />}>
              <Route path="/celebrations" element={<CelebrationsPage />} />
            </Route>

            {/* Employee Reimbursements — module gated */}
            <Route element={<RequireModule moduleId="reimbursements" />}>
              <Route path="/reimbursements" element={<ReimbursementsPage />} />
            </Route>

            {/* Employee Advances — module gated */}
            <Route element={<RequireModule moduleId="advances" />}>
              <Route path="/advances" element={<AdvancesPage />} />
            </Route>

            {/* Performance Reviews — module gated */}
            <Route element={<RequireModule moduleId="performance" />}>
              <Route path="/performance" element={<PerformancePage />} />
            </Route>

            {/* Company Policies — module gated */}
            <Route element={<RequireModule moduleId="policies" />}>
              <Route path="/policies" element={<PoliciesPage />} />
            </Route>

            {/* Employees & Directory */}
            <Route element={<RequireRole roles={HR_AND_PAYROLL_ROLES} />}>
              <Route path="/employees" element={<EmployeesPage />} />

              <Route element={<RequireModule moduleId="contracts" />}>
                <Route path="/contracts" element={<ContractsPage />} />
              </Route>

              <Route element={<RequireModule moduleId="schedules" />}>
                <Route path="/schedules" element={<SchedulesPage />} />
              </Route>
            </Route>

            {/* Self-Service Payslips — all employees & managers (module gated) */}
            <Route element={<RequireModule moduleId="payroll" />}>
              <Route path="/my-payslips" element={<MyPayslipsPage />} />
            </Route>

            {/* Payroll / Payruns & Salary Config — module gated */}
            <Route element={<RequireRole roles={PAYROLL_ROLES} />}>
              <Route element={<RequireModule moduleId="payroll" />}>
                <Route path="/payruns" element={<PayrunsPage />} />
                <Route path="/payruns/:id" element={<PayslipDetailPage />} />
                <Route path="/payroll" element={<Navigate to="/payruns" replace />} />
                <Route path="/salary-config" element={<SalaryConfigPage />} />
              </Route>

              <Route element={<RequireModule moduleId="reports" />}>
                <Route path="/reports" element={<ReportsPage />} />
              </Route>
            </Route>

            {/* Customization Center, Organisation Settings & User Access */}
            <Route element={<RequireRole roles={ALL_ADMIN_ROLES} />}>
              <Route path="/settings/customization" element={<CustomizationPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/organizations" element={<OrganizationsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<CatchAllRoute />} />
      </Routes>
    </Suspense>
  );
}
