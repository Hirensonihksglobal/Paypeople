import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from '../features/landing/pages/LandingPage.jsx';
import AppShell from './layout/AppShell.jsx';
import RequireAuth from './guards/RequireAuth.jsx';
import RequireRole from './guards/RequireRole.jsx';
import RequireModule from './guards/RequireModule.jsx';
import LoginPage from '../features/auth/pages/LoginPage.jsx';
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx';
import EmployeesPage from '../features/employees/pages/EmployeesPage.jsx';
import EmployeeProfilePage from '../features/employees/pages/EmployeeProfilePage.jsx';
import ContractsPage from '../features/contracts/pages/ContractsPage.jsx';
import SchedulesPage from '../features/schedules/pages/SchedulesPage.jsx';
import AttendancePage from '../features/attendance/pages/AttendancePage.jsx';
import TimeOffPage from '../features/timeoff/pages/TimeOffPage.jsx';
import PayrunsPage from '../features/payroll-run/pages/PayrunsPage.jsx';
import PayslipDetailPage from '../features/payroll-run/pages/PayslipDetailPage.jsx';
import ReportsPage from '../features/reports/pages/ReportsPage.jsx';
import SalaryConfigPage from '../features/payroll-config/pages/SalaryConfigPage.jsx';
import AdminPage from '../features/admin/pages/AdminPage.jsx';
import CustomizationPage from '../features/customization/pages/CustomizationPage.jsx';
import OrganizationsPage from '../features/organizations/pages/OrganizationsPage.jsx';
import CelebrationsPage from '../features/celebrations/pages/CelebrationsPage.jsx';
import ReimbursementsPage from '../features/reimbursements/pages/ReimbursementsPage.jsx';
import AdvancesPage from '../features/advances/pages/AdvancesPage.jsx';

// Role Groups
const ALL_ADMIN_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN'];
const HR_AND_PAYROLL_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER'];
const PAYROLL_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER'];
const SYSTEM_ADMIN_ONLY = ['SYSTEM_ADMIN', 'ADMIN'];

export default function Router() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          {/* Dashboard — all authenticated roles */}
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* User Profile — accessible to self and admins */}
          <Route path="/profile" element={<EmployeeProfilePage />} />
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

          {/* Customization Center — Organization & System Admins */}
          <Route element={<RequireRole roles={ALL_ADMIN_ROLES} />}>
            <Route path="/settings/customization" element={<CustomizationPage />} />
          </Route>

          {/* Platform Management & User Admin — System Admins */}
          <Route element={<RequireRole roles={SYSTEM_ADMIN_ONLY} />}>
            <Route path="/organizations" element={<OrganizationsPage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
