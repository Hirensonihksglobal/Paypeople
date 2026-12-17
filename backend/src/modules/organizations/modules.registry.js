// ─── Pay365 Central Module Registry ──────────────────────────────────────────
// Defines all system modules, their metadata, dependencies, submodules,
// and default configuration rules.

export const MODULE_REGISTRY = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    description: 'Executive overview, live KPI cards, and operational activity summaries.',
    icon: 'LayoutDashboard',
    category: 'Core',
    isCore: true, // Cannot be disabled by organization admin
    defaultEnabled: true,
    dependencies: [],
    availableSubmodules: [
      { id: 'kpiCards', name: 'KPI Metric Cards', description: 'Show headcounts, net payroll, attendance stats', default: true },
      { id: 'payrollTrends', name: 'Payroll Trend Charts', description: 'Monthly gross vs net expense trends', default: true },
      { id: 'quickActions', name: 'Quick Action Shortcuts', description: 'One-click buttons for common tasks', default: true },
    ],
  },
  {
    id: 'employees',
    name: 'Employee Management',
    description: 'Employee directory, profiles, job titles, departments, and custom fields.',
    icon: 'Users',
    category: 'Core HR',
    isCore: true, // Cannot be disabled
    defaultEnabled: true,
    dependencies: [],
    availableSubmodules: [
      { id: 'departments', name: 'Departments & Hierarchy', description: 'Organizational department trees', default: true },
      { id: 'jobPositions', name: 'Job Positions', description: 'Designations and job roles', default: true },
      { id: 'customFields', name: 'Custom Employee Fields', description: 'Configurable additional employee attributes', default: true },
    ],
  },
  {
    id: 'attendance',
    name: 'Attendance',
    description: 'Daily check-in / check-out, worked hours calculation, late tracking, and punch corrections.',
    icon: 'Clock',
    category: 'Workforce',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'checkInOut', name: 'Web Check-in / Check-out', description: 'Self-service punching from web interface', default: true },
      { id: 'manualAttendance', name: 'Manual Attendance Entry', description: 'Admin/HR manual daily record logging', default: true },
      { id: 'attendanceCorrections', name: 'Correction Requests', description: 'Employee miss-punch correction workflow', default: true },
      { id: 'overtime', name: 'Overtime Tracking', description: 'Calculate and log hours worked beyond schedule', default: true },
      { id: 'wfh', name: 'Work From Home (WFH)', description: 'Allow WFH status tagging on attendance entries', default: true },
      { id: 'autoAttendance', name: 'Automatic Attendance', description: 'Auto-mark scheduled working days as present unless on leave/holiday', default: false },
    ],
  },
  {
    id: 'timeoff',
    name: 'Leave Management',
    description: 'Time off requests, annual allocations, multi-step approvals, and leave balance ledgers.',
    icon: 'Calendar',
    category: 'Workforce',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'allocations', name: 'Leave Allocations', description: 'Annual/periodic quota allocations per type', default: true },
      { id: 'approvals', name: 'Approval Workflows', description: 'Manager and HR multi-tier approval', default: true },
      { id: 'halfDay', name: 'Half-Day Leaves', description: 'Allow 0.5 day time off applications', default: true },
      { id: 'negativeBalance', name: 'Allow Negative Balance', description: 'Permit leave requests exceeding balance', default: false },
    ],
  },
  {
    id: 'contracts',
    name: 'Contracts & Terms',
    description: 'Employment agreements, wage rates, terms, and historical contract snapshots.',
    icon: 'FileText',
    category: 'Compensation',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'wageManagement', name: 'Wage History', description: 'Track base wage amendments over time', default: true },
      { id: 'contractTypes', name: 'Multiple Contract Types', description: 'Full-time, Part-time, Contract, Intern', default: true },
    ],
  },
  {
    id: 'schedules',
    name: 'Working Schedules',
    description: 'Weekly day-by-day work shifts, start/end hours, break durations, and weekly hour totals.',
    icon: 'CalendarCheck',
    category: 'Workforce',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'customSchedules', name: 'Multiple Schedules', description: 'Different schedules for different teams', default: true },
    ],
  },
  {
    id: 'payroll',
    name: 'Payroll & Payslips',
    description: 'Salary structures, sequenced formula rules, payrun wizard, validation, and PDF payslips.',
    icon: 'DollarSign',
    category: 'Compensation',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    optionalIntegrations: ['attendance', 'timeoff'],
    availableSubmodules: [
      { id: 'attendanceSalary', name: 'Attendance Integration', description: 'Prorate salary based on worked days/hours (requires Attendance)', default: true },
      { id: 'unpaidLeaveDeduction', name: 'Unpaid Leave Deduction', description: 'Deduct salary for approved unpaid leaves (requires Leave)', default: true },
      { id: 'payslipPdf', name: 'Printable PDF Payslips', description: 'Generate formatted PDF downloads for staff', default: true },
      { id: 'emailDelivery', name: 'Bulk Email Delivery', description: 'Send digital payslips to employee mailboxes', default: true },
    ],
  },
  {
    id: 'reports',
    name: 'Analytics & Reports',
    description: 'Cross-module reporting, salary registers, attendance digests, and CSV/Excel exports.',
    icon: 'BarChart2',
    category: 'Analytics',
    isCore: false,
    defaultEnabled: true,
    dependencies: [],
    availableSubmodules: [
      { id: 'payrollReports', name: 'Payroll Registers', description: 'Monthly summaries and deduction registers', default: true },
      { id: 'attendanceReports', name: 'Attendance Digests', description: 'Late arrival and absence reports', default: true },
      { id: 'leaveReports', name: 'Leave Utilization', description: 'Balance and taken days reports', default: true },
    ],
  },
  {
    id: 'documents',
    name: 'Employee Documents',
    description: 'Identity proofs, educational certificates, tax declarations, and signed letters.',
    icon: 'Folder',
    category: 'HR Tools',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'documentUpload', name: 'File Storage', description: 'Store PDF/image records securely', default: true },
    ],
  },
  {
    id: 'notifications',
    name: 'Notification Center',
    description: 'In-app alert feeds for leave requests, attendance alerts, and payroll disbursements.',
    icon: 'Bell',
    category: 'System',
    isCore: false,
    defaultEnabled: true,
    dependencies: [],
    availableSubmodules: [
      { id: 'inAppFeed', name: 'Live Notifications Feed', description: 'Dropdown notification center in header', default: true },
    ],
  },
  {
    id: 'celebrations',
    name: 'Celebrations & Employee Events',
    description: 'Track employee birthdays, work anniversaries, service milestones, compliance expiries, and celebration alerts.',
    icon: 'PartyPopper',
    category: 'Employee Experience',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'birthdays', name: 'Birthday Celebrations', description: 'Track birthdays and send celebration wishes', default: true },
      { id: 'workAnniversaries', name: 'Work Anniversaries', description: 'Celebrate service milestones (1yr, 3yr, 5yr, etc.)', default: true },
      { id: 'weddingAnniversaries', name: 'Wedding Anniversaries', description: 'Optional personal milestone celebration (opt-in)', default: false },
      { id: 'customEvents', name: 'Custom Dates & Milestones', description: 'Probation, certification, and custom events', default: true },
      { id: 'dashboardWidgets', name: 'Upcoming Celebrations Widget', description: 'Show celebration cards on executive dashboard', default: true },
      { id: 'emailNotifications', name: 'Automated Email Wishes', description: 'Dispatch celebratory emails to staff and teams', default: false },
    ],
  },
  {
    id: 'reimbursements',
    name: 'Employee Reimbursements',
    description: 'Employee expense claims, multi-level manager & finance approvals, receipt attachments, and settlement tracking.',
    icon: 'Receipt',
    category: 'Compensation',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'expenseClaims', name: 'Self-Service Claims', description: 'Allow employees to submit expense reimbursements', default: true },
      { id: 'receiptAttachments', name: 'Receipt Attachments', description: 'Mandatory/optional receipt and bill image uploads', default: true },
      { id: 'managerApproval', name: 'Reporting Manager Review', description: 'Routing claims to reporting managers for sign-off', default: true },
      { id: 'financeApproval', name: 'Finance Review & Verification', description: 'Final financial verification before payout', default: true },
      { id: 'paymentTracking', name: 'Disbursement Tracking', description: 'Track payment mode, reference ID, and paid dates', default: true },
      { id: 'reimbursementReports', name: 'Expense Reports & Analytics', description: 'Category and employee expense audit registers', default: true },
    ],
  },
  {
    id: 'advances',
    name: 'Employee Advances',
    description: 'Salary and emergency advance requests, multi-tier approvals, installment schedules, and payroll deduction integration.',
    icon: 'WalletCards',
    category: 'Compensation',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    optionalIntegrations: ['payroll'],
    availableSubmodules: [
      { id: 'advanceRequests', name: 'Advance Requests', description: 'Self-service advance applications with purpose notes', default: true },
      { id: 'managerApproval', name: 'Manager Approval', description: 'First-level line manager approval', default: true },
      { id: 'financeApproval', name: 'Finance & HR Sign-off', description: 'Disbursement authorization and installment plan lock', default: true },
      { id: 'repaymentTracking', name: 'Repayment Schedule Ledger', description: 'Installment tracking, partial payment, and settlement', default: true },
      { id: 'payrollDeduction', name: 'Payroll Auto-Deduction', description: 'Automatically recover installments from monthly payslips', default: true },
      { id: 'advanceReports', name: 'Advances & Recovery Reports', description: 'Outstanding balances, overdue schedules, and audit trail', default: true },
    ],
  },
  {
    id: 'performance',
    name: 'Performance Reviews',
    description: 'Review templates, self-assessments, manager feedback, and appraisal history.',
    icon: 'Award',
    category: 'HR Tools',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'selfReview', name: 'Employee Self-Assessment', description: 'Allow employees to fill self-review forms', default: true },
      { id: 'managerReview', name: 'Manager Evaluation', description: 'Manager ratings, comments, and finalization', default: true },
    ],
  },
  {
    id: 'policies',
    name: 'Company Policies',
    description: 'Publish policies, PDF handbooks, version history, and track employee acknowledgements.',
    icon: 'BookOpen',
    category: 'HR Tools',
    isCore: false,
    defaultEnabled: true,
    dependencies: ['employees'],
    availableSubmodules: [
      { id: 'acknowledgements', name: 'Employee Acknowledgements', description: 'Track policy read & acceptance receipts', default: true },
    ],
  },
];

export function getModuleById(id) {
  return MODULE_REGISTRY.find((m) => m.id === id);
}

export function validateModuleDependencies(enabledModuleIds) {
  const missing = [];
  for (const modId of enabledModuleIds) {
    const mod = getModuleById(modId);
    if (mod && mod.dependencies) {
      for (const dep of mod.dependencies) {
        if (!enabledModuleIds.includes(dep)) {
          missing.push({
            module: modId,
            moduleName: mod.name,
            missingDependency: dep,
            dependencyName: getModuleById(dep)?.name || dep,
          });
        }
      }
    }
  }
  return missing;
}
