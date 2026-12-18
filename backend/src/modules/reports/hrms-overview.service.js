import { prisma } from '../../shared/prisma.js';
import { getBusinessAttendanceDate } from '../../shared/timezone.js';
import { getOrgHrmsSettings, resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';
import { calculateServiceDuration } from '../employees/employees.service.js';

function startOfMonthUtc(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export async function getHrmsOverview(filters = {}, user = {}) {
  const isSuperAdmin = user.role === 'SYSTEM_ADMIN' || user.role === 'ADMIN';
  const orgId = isSuperAdmin
    ? (filters.organization_id || (await resolveDefaultOrgId(user.organization_id)))
    : await resolveDefaultOrgId(user.organization_id);

  const hrmsSettings = await getOrgHrmsSettings(orgId);
  const today = getBusinessAttendanceDate(new Date());
  const todayStr = today.toISOString().slice(0, 10);
  const monthStart = startOfMonthUtc(today);
  const in14Days = new Date(today);
  in14Days.setUTCDate(in14Days.getUTCDate() + 14);
  const in30Days = new Date(today);
  in30Days.setUTCDate(in30Days.getUTCDate() + 30);
  const in45Days = new Date(today);
  in45Days.setUTCDate(in45Days.getUTCDate() + 45);

  const empWhere = {};
  if (orgId) empWhere.organizationId = orgId;
  if (filters.department_id && filters.department_id !== 'all') empWhere.departmentId = filters.department_id;
  if (filters.designation_id && filters.designation_id !== 'all') empWhere.jobId = filters.designation_id;
  if (filters.branch && filters.branch !== 'all') empWhere.workBranch = filters.branch;
  if (user.role === 'MANAGER' && user.employee_id) {
    empWhere.OR = [{ id: user.employee_id }, { managerId: user.employee_id }];
  }
  if (filters.employee_type && filters.employee_type !== 'all') {
    empWhere.contracts = { some: { status: 'ACTIVE', contractType: filters.employee_type } };
  }

  const [
    employees,
    todayAttendances,
    todayApprovedLeaves,
    todayHoliday,
    pendingReviews,
    publishedAckPolicies,
    allPolicyAcks,
    expiringContracts,
    orgs,
  ] = await Promise.all([
    prisma.employee.findMany({
      where: empWhere,
      include: {
        department: { select: { id: true, name: true } },
        job: { select: { id: true, name: true } },
        workingSchedule: { include: { lines: true } },
        contracts: {
          where: { status: 'ACTIVE' },
          orderBy: { startDate: 'desc' },
          take: 1,
          select: { id: true, contractType: true, endDate: true },
        },
        _count: {
          select: {
            documents: { where: { isArchived: false } },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        attendanceDate: today,
        employee: empWhere,
      },
      select: { employeeId: true, status: true, workLocation: true },
    }),
    prisma.timeOffRequest.findMany({
      where: {
        status: 'APPROVED',
        dateFrom: { lte: today },
        dateTo: { gte: today },
        employee: empWhere,
      },
      select: { employeeId: true },
    }),
    prisma.holiday.findFirst({
      where: {
        holidayDate: today,
        isOptional: false,
        ...(orgId ? { OR: [{ organizationId: orgId }, { organizationId: null }] } : {}),
      },
      select: { id: true, name: true },
    }),
    prisma.performanceReviewAssignment.findMany({
      where: {
        ...(orgId ? { organizationId: orgId } : {}),
        isArchived: false,
        status: { in: ['PENDING', 'IN_PROGRESS', 'SUBMITTED'] },
      },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
      take: 25,
    }),
    prisma.companyPolicy.findMany({
      where: {
        ...(orgId ? { organizationId: orgId } : {}),
        status: 'PUBLISHED',
        requiresAcknowledgement: true,
      },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1, select: { id: true, versionNumber: true } },
      },
    }),
    prisma.policyAcknowledgement.findMany({
      where: orgId ? { organizationId: orgId } : {},
      select: { policyId: true, versionId: true, employeeId: true },
    }),
    prisma.contract.findMany({
      where: {
        status: 'ACTIVE',
        endDate: { gte: today, lte: in45Days },
        employee: empWhere,
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
      orderBy: { endDate: 'asc' },
      take: 20,
    }),
    isSuperAdmin
      ? prisma.organization.findMany({ where: { isActive: true }, select: { id: true, name: true, code: true } })
      : Promise.resolve([]),
  ]);

  const attByEmp = new Map(todayAttendances.map((a) => [a.employeeId, a]));
  const leaveEmpSet = new Set(todayApprovedLeaves.map((l) => l.employeeId));
  const dayOfWeek = today.getUTCDay();

  // KPI Counters
  let activeCount = 0;
  let inactiveCount = 0;
  let newJoinersMonth = 0;
  let onProbation = 0;
  let onNotice = 0;
  let onLeaveToday = 0;
  let presentToday = 0;
  let absentToday = 0;
  let wfhToday = 0;
  let wfoToday = 0;
  let weeklyOffToday = 0;
  let holidayTodayCount = 0;

  // Chart Aggregations
  const byDeptMap = new Map();
  const byJobMap = new Map();
  const byEmpTypeMap = new Map();
  const byGenderMap = new Map();
  const tenureBuckets = { '< 1 Year': 0, '1-2 Years': 0, '2-5 Years': 0, '5+ Years': 0 };
  const branchSet = new Set();
  const joiningByMonth = new Map();
  const attritionByMonth = new Map();

  // Alerts Lists
  const probationEndingSoon = [];
  const noticePeriodList = [];
  const upcomingAnniversaries = [];
  const upcomingBirthdays = [];
  const missingDocumentsList = [];
  const incompleteProfilesList = [];

  // Initialize last 6 months trend buckets
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    joiningByMonth.set(key, 0);
    attritionByMonth.set(key, 0);
  }

  for (const emp of employees) {
    const fullName = `${emp.firstName} ${emp.lastName}`.trim();
    if (emp.workBranch) branchSet.add(emp.workBranch);

    if (emp.status === 'ACTIVE' || emp.status === 'ON_LEAVE') activeCount += 1;
    else inactiveCount += 1;

    if (emp.hireDate && new Date(emp.hireDate) >= monthStart) {
      newJoinersMonth += 1;
    }

    if (emp.hireDate) {
      const hireKey = new Date(emp.hireDate).toISOString().slice(0, 7);
      if (joiningByMonth.has(hireKey)) {
        joiningByMonth.set(hireKey, joiningByMonth.get(hireKey) + 1);
      }
    }
    if (emp.terminationDate) {
      const termKey = new Date(emp.terminationDate).toISOString().slice(0, 7);
      if (attritionByMonth.has(termKey)) {
        attritionByMonth.set(termKey, attritionByMonth.get(termKey) + 1);
      }
    }

    // Probation
    if (emp.probationEndDate && new Date(emp.probationEndDate) >= today && emp.status !== 'TERMINATED') {
      onProbation += 1;
      if (new Date(emp.probationEndDate) <= in30Days) {
        probationEndingSoon.push({
          id: emp.id,
          employee_code: emp.employeeCode,
          name: fullName,
          probation_end_date: emp.probationEndDate,
        });
      }
    }

    // Notice period
    const inNoticeWindow =
      emp.status !== 'TERMINATED' &&
      emp.noticePeriodEndDate &&
      new Date(emp.noticePeriodEndDate) >= today &&
      (!emp.noticePeriodStartDate || new Date(emp.noticePeriodStartDate) <= today);
    if (inNoticeWindow) {
      onNotice += 1;
      noticePeriodList.push({
        id: emp.id,
        employee_code: emp.employeeCode,
        name: fullName,
        notice_period_end_date: emp.noticePeriodEndDate,
      });
    }

    // Today attendance status (for active/non-terminated employees)
    if (emp.status !== 'TERMINATED' && emp.status !== 'SUSPENDED') {
      const att = attByEmp.get(emp.id);
      const isLeave = leaveEmpSet.has(emp.id) || emp.status === 'ON_LEAVE' || att?.status === 'ON_LEAVE';
      const scheduleLines = emp.workingSchedule?.lines || [];
      const isWorkingDay =
        scheduleLines.length > 0
          ? scheduleLines.some((l) => l.dayOfWeek === dayOfWeek)
          : dayOfWeek >= 1 && dayOfWeek <= 5;

      if (todayHoliday) {
        holidayTodayCount += 1;
      } else if (isLeave) {
        onLeaveToday += 1;
      } else if (att) {
        presentToday += 1;
        const loc = (att.workLocation || 'OFFICE').toUpperCase();
        if (loc === 'HOME' || att.status === 'WORK_FROM_HOME') wfhToday += 1;
        else if (loc === 'OFFICE') wfoToday += 1;
      } else if (!isWorkingDay) {
        weeklyOffToday += 1;
      } else {
        absentToday += 1;
      }
    }

    // Distributions (Active + On Leave)
    if (emp.status !== 'TERMINATED') {
      const deptName = emp.department?.name || 'Unassigned';
      byDeptMap.set(deptName, (byDeptMap.get(deptName) || 0) + 1);

      const jobName = emp.job?.name || 'Unassigned';
      byJobMap.set(jobName, (byJobMap.get(jobName) || 0) + 1);

      const cType = emp.contracts?.[0]?.contractType || 'UNASSIGNED';
      byEmpTypeMap.set(cType, (byEmpTypeMap.get(cType) || 0) + 1);

      const gender = emp.gender || 'Unspecified';
      byGenderMap.set(gender, (byGenderMap.get(gender) || 0) + 1);

      const dur = calculateServiceDuration(emp.hireDate, emp.terminationDate, emp.status);
      if (dur.total_months < 12) tenureBuckets['< 1 Year'] += 1;
      else if (dur.total_months < 24) tenureBuckets['1-2 Years'] += 1;
      else if (dur.total_months < 60) tenureBuckets['2-5 Years'] += 1;
      else tenureBuckets['5+ Years'] += 1;

      if ((emp._count?.documents || 0) === 0) {
        missingDocumentsList.push({
          id: emp.id,
          employee_code: emp.employeeCode,
          name: fullName,
          department: deptName,
        });
      }

      if (!emp.phone || !emp.dateOfBirth || !emp.bankAccountNumber || !emp.panNumber) {
        incompleteProfilesList.push({
          id: emp.id,
          employee_code: emp.employeeCode,
          name: fullName,
          missing: [
            !emp.phone ? 'Phone' : null,
            !emp.dateOfBirth ? 'DOB' : null,
            !emp.panNumber ? 'PAN' : null,
            !emp.bankAccountNumber ? 'Bank' : null,
          ].filter(Boolean),
        });
      }

      // Upcoming birthdays & anniversaries (within next 14 days)
      const checkUpcomingRecurring = (dateVal) => {
        if (!dateVal) return null;
        const src = new Date(dateVal);
        const candidate = new Date(Date.UTC(today.getUTCFullYear(), src.getUTCMonth(), src.getUTCDate()));
        if (candidate < today) {
          candidate.setUTCFullYear(today.getUTCFullYear() + 1);
        }
        const diffDays = Math.round((candidate - today) / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= 14 ? { diffDays, date: candidate.toISOString().slice(0, 10) } : null;
      };

      if (hrmsSettings.showBirthdaysOnDashboard !== false && !emp.celebrationOptOut) {
        const bday = checkUpcomingRecurring(emp.dateOfBirth);
        if (bday) {
          upcomingBirthdays.push({
            id: emp.id,
            employee_code: emp.employeeCode,
            name: fullName,
            days_until: bday.diffDays,
            date: bday.date,
          });
        }
      }

      if (emp.hireDate && new Date(emp.hireDate) < today) {
        const anniv = checkUpcomingRecurring(emp.hireDate);
        if (anniv) {
          const yearsCompleted = today.getUTCFullYear() - new Date(emp.hireDate).getUTCFullYear();
          if (yearsCompleted >= 1) {
            upcomingAnniversaries.push({
              id: emp.id,
              employee_code: emp.employeeCode,
              name: fullName,
              years: yearsCompleted,
              days_until: anniv.diffDays,
              date: anniv.date,
            });
          }
        }
      }
    }
  }

  // Pending Policy Acknowledgements summary
  const activeEmployeeIds = new Set(
    employees.filter((e) => e.status !== 'TERMINATED').map((e) => e.id)
  );
  const pendingPoliciesList = publishedAckPolicies
    .map((policy) => {
      const latestVer = policy.versions?.[0];
      if (!latestVer) return null;
      const ackedEmpIds = new Set(
        allPolicyAcks
          .filter((a) => a.policyId === policy.id && a.versionId === latestVer.id)
          .map((a) => a.employeeId)
      );
      let pendingCount = 0;
      for (const empId of activeEmployeeIds) {
        if (!ackedEmpIds.has(empId)) pendingCount += 1;
      }
      return pendingCount > 0
        ? {
            id: policy.id,
            title: policy.title,
            version_number: latestVer.versionNumber,
            pending_count: pendingCount,
          }
        : null;
    })
    .filter(Boolean);

  return {
    as_of_date: todayStr,
    kpis: {
      total_employees: employees.length,
      active_employees: activeCount,
      inactive_employees: inactiveCount,
      new_joiners_this_month: newJoinersMonth,
      on_probation: onProbation,
      on_notice_period: onNotice,
      on_leave_today: onLeaveToday,
      present_today: presentToday,
      absent_today: absentToday,
      wfh_today: wfhToday,
      wfo_today: wfoToday,
      on_weekly_off_today: weeklyOffToday,
      on_holiday_today: holidayTodayCount,
    },
    charts: {
      by_department: Array.from(byDeptMap.entries()).map(([label, count]) => ({ label, count })),
      by_designation: Array.from(byJobMap.entries()).map(([label, count]) => ({ label, count })),
      by_employment_type: Array.from(byEmpTypeMap.entries()).map(([label, count]) => ({
        label: label.replace(/_/g, ' '),
        raw_type: label,
        count,
      })),
      by_gender: Array.from(byGenderMap.entries()).map(([label, count]) => ({ label, count })),
      joining_trends: Array.from(joiningByMonth.entries()).map(([month, count]) => ({ month, count })),
      attrition_trends: Array.from(attritionByMonth.entries()).map(([month, count]) => ({ month, count })),
      probation_status: [
        { label: 'On Probation', count: onProbation },
        { label: 'Confirmed', count: Math.max(0, activeCount - onProbation) },
      ],
      tenure_distribution: Object.entries(tenureBuckets).map(([label, count]) => ({ label, count })),
    },
    alerts: {
      probation_ending_soon: probationEndingSoon,
      notice_period_employees: noticePeriodList,
      upcoming_anniversaries: upcomingAnniversaries.sort((a, b) => a.days_until - b.days_until),
      upcoming_birthdays: upcomingBirthdays.sort((a, b) => a.days_until - b.days_until),
      missing_joining_documents: missingDocumentsList.slice(0, 20),
      missing_joining_documents_count: missingDocumentsList.length,
      pending_performance_reviews: pendingReviews.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        due_date: r.dueDate,
        employee_name: r.employee ? `${r.employee.firstName} ${r.employee.lastName}`.trim() : 'Employee',
      })),
      pending_policy_acknowledgements: pendingPoliciesList,
      incomplete_profiles: incompleteProfilesList.slice(0, 20),
      incomplete_profiles_count: incompleteProfilesList.length,
      expiring_contracts: expiringContracts.map((c) => ({
        id: c.id,
        reference: c.reference,
        end_date: c.endDate,
        employee_id: c.employeeId,
        employee_name: c.employee ? `${c.employee.firstName} ${c.employee.lastName}`.trim() : 'Employee',
      })),
    },
    filter_options: {
      organizations: orgs,
      branches: Array.from(branchSet).sort(),
    },
  };
}
