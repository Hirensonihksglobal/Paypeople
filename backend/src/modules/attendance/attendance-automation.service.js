import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { getBusinessAttendanceDate } from '../../shared/timezone.js';
import { getOrgHrmsSettings, resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';

function buildIstDateTime(dateObj, minutesFromMidnight) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  const hh = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
  const mm = String(minutesFromMidnight % 60).padStart(2, '0');
  return new Date(`${y}-${m}-${d}T${hh}:${mm}:00+05:30`);
}

function formatAutomationLog(log) {
  if (!log) return null;
  const markedTotal = (log.markedPresentCount || 0) + (log.markedLeaveCount || 0);
  const skippedTotal = (log.skippedManualCount || 0) + (log.skippedHolidayOrOffCount || 0);
  return {
    ...log,
    target_date: log.runDate ? log.runDate.toISOString().slice(0, 10) : null,
    trigger_type: log.triggerType,
    status: 'COMPLETED',
    marked_count: markedTotal,
    marked_present_count: log.markedPresentCount || 0,
    marked_leave_count: log.markedLeaveCount || 0,
    skipped_count: skippedTotal,
    summary_note: `Present: ${log.markedPresentCount || 0}, Leave: ${log.markedLeaveCount || 0}, Manual preserved: ${log.skippedManualCount || 0}, Off/Holiday: ${log.skippedHolidayOrOffCount || 0}`,
  };
}

export async function runAutomaticAttendance({
  organizationId,
  date,
  triggerType = 'MANUAL',
  actorId = null,
} = {}) {
  const orgId = await resolveDefaultOrgId(organizationId);
  if (!orgId) {
    throw new AppError(400, 'ORG_REQUIRED', 'Organization ID is required');
  }

  const hrmsSettings = await getOrgHrmsSettings(orgId);
  if (!hrmsSettings.automaticAttendanceEnabled) {
    if (triggerType === 'MANUAL') {
      throw new AppError(
        400,
        'AUTO_ATTENDANCE_DISABLED',
        'Automatic attendance is disabled for this organisation. Enable it in Organisation Settings first.'
      );
    }
    return { skipped: true, reason: 'AUTO_ATTENDANCE_DISABLED' };
  }

  const targetDate = getBusinessAttendanceDate(date || new Date());
  const dateStr = targetDate.toISOString().slice(0, 10);
  const dayOfWeek = targetDate.getUTCDay(); // 0 = Sun ... 6 = Sat

  // 1. Respect public holidays
  const holiday = await prisma.holiday.findFirst({
    where: {
      holidayDate: targetDate,
      isOptional: false,
      OR: [{ organizationId: orgId }, { organizationId: null }],
    },
  });

  // 2. Fetch employees eligible on targetDate (handles mid-month joiners & leavers)
  const employees = await prisma.employee.findMany({
    where: {
      organizationId: orgId,
      hireDate: { lte: targetDate },
      OR: [{ terminationDate: null }, { terminationDate: { gte: targetDate } }],
      status: { not: 'SUSPENDED' },
    },
    include: {
      workingSchedule: { include: { lines: true } },
    },
  });

  if (holiday) {
    const log = await prisma.attendanceAutomationLog.create({
      data: {
        organizationId: orgId,
        runDate: targetDate,
        triggerType,
        triggeredById: actorId,
        processedCount: employees.length,
        markedPresentCount: 0,
        markedLeaveCount: 0,
        skippedManualCount: 0,
        skippedHolidayOrOffCount: employees.length,
        details: { date: dateStr, holiday: holiday.name },
      },
    });
    return formatAutomationLog(log);
  }

  const employeeIds = employees.map((e) => e.id);

  const [existingRecords, approvedLeaves] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        employeeId: { in: employeeIds },
        attendanceDate: targetDate,
      },
      select: { id: true, employeeId: true, source: true, isManualOverride: true },
    }),
    prisma.timeOffRequest.findMany({
      where: {
        employeeId: { in: employeeIds },
        status: 'APPROVED',
        dateFrom: { lte: targetDate },
        dateTo: { gte: targetDate },
      },
      include: { type: { select: { name: true, code: true } } },
    }),
  ]);

  const existingByEmp = new Map(existingRecords.map((r) => [r.employeeId, r]));
  const leaveByEmp = new Map(approvedLeaves.map((l) => [l.employeeId, l]));

  let defaultLoc = (hrmsSettings.automaticAttendanceDefaultLocation || 'OFFICE').toUpperCase();
  if (defaultLoc === 'HOME' && !hrmsSettings.workFromHomeEnabled) defaultLoc = 'OFFICE';
  if (defaultLoc === 'OFFICE' && !hrmsSettings.workFromOfficeEnabled && hrmsSettings.workFromHomeEnabled) {
    defaultLoc = 'HOME';
  }

  let markedPresentCount = 0;
  let markedLeaveCount = 0;
  let skippedManualCount = 0;
  let skippedHolidayOrOffCount = 0;

  await prisma.$transaction(async (tx) => {
    for (const emp of employees) {
      // Never overwrite any existing attendance (especially manual edits / self punches / previous auto runs)
      if (existingByEmp.has(emp.id)) {
        skippedManualCount += 1;
        continue;
      }

      // Skip terminated employees who have status TERMINATED and no terminationDate set
      if (emp.status === 'TERMINATED' && (!emp.terminationDate || emp.terminationDate < targetDate)) {
        skippedHolidayOrOffCount += 1;
        continue;
      }

      // Check schedule for weekly off
      const scheduleLines = emp.workingSchedule?.lines || [];
      const hasExplicitSchedule = scheduleLines.length > 0;
      const dayLine = scheduleLines.find((l) => l.dayOfWeek === dayOfWeek);
      const isWorkingDay = hasExplicitSchedule ? Boolean(dayLine) : dayOfWeek >= 1 && dayOfWeek <= 5;

      if (!isWorkingDay) {
        skippedHolidayOrOffCount += 1;
        continue;
      }

      // Check approved leave
      const leave = leaveByEmp.get(emp.id);
      if (leave) {
        const startMins = dayLine?.startMinutes ?? 540;
        await tx.attendance.create({
          data: {
            organizationId: orgId,
            employeeId: emp.id,
            attendanceDate: targetDate,
            checkIn: buildIstDateTime(targetDate, startMins),
            checkOut: null,
            workedHours: 0,
            overtimeHours: 0,
            status: 'ON_LEAVE',
            source: 'AUTO',
            workLocation: defaultLoc,
            isManualOverride: false,
            note: `Auto-marked: Approved ${leave.type?.name || 'Leave'}`,
          },
        });
        markedLeaveCount += 1;
        continue;
      }

      const startMins = dayLine?.startMinutes ?? 540; // 09:00
      const endMins = dayLine?.endMinutes ?? 1080;  // 18:00
      const breakMins = dayLine?.breakMinutes ?? 60;
      const workedHours = Number(Math.max(0, (endMins - startMins - breakMins) / 60).toFixed(2));

      await tx.attendance.create({
        data: {
          organizationId: orgId,
          employeeId: emp.id,
          attendanceDate: targetDate,
          checkIn: buildIstDateTime(targetDate, startMins),
          checkOut: buildIstDateTime(targetDate, endMins),
          workedHours,
          overtimeHours: 0,
          status: defaultLoc === 'HOME' ? 'WORK_FROM_HOME' : 'PRESENT',
          source: 'AUTO',
          workLocation: defaultLoc,
          isManualOverride: false,
          note: 'Auto-marked on scheduled working day',
        },
      });
      markedPresentCount += 1;
    }

    await writeAudit(tx, {
      actorId,
      action: 'ATTENDANCE_AUTO_RUN',
      entity: 'attendance_automation',
      entityId: orgId,
      payload: {
        date: dateStr,
        triggerType,
        processed: employees.length,
        markedPresentCount,
        markedLeaveCount,
        skippedManualCount,
        skippedHolidayOrOffCount,
      },
    });
  }, { maxWait: 10000, timeout: 30000 });

  const log = await prisma.attendanceAutomationLog.create({
    data: {
      organizationId: orgId,
      runDate: targetDate,
      triggerType,
      triggeredById: actorId,
      processedCount: employees.length,
      markedPresentCount,
      markedLeaveCount,
      skippedManualCount,
      skippedHolidayOrOffCount,
      details: { date: dateStr, defaultLocation: defaultLoc },
    },
  });

  return formatAutomationLog(log);
}

export async function listAutomationLogs(organizationId, limit = 20) {
  const orgId = await resolveDefaultOrgId(organizationId);
  if (!orgId) return [];
  const logs = await prisma.attendanceAutomationLog.findMany({
    where: { organizationId: orgId },
    orderBy: [{ runDate: 'desc' }, { createdAt: 'desc' }],
    take: Math.min(50, Math.max(1, Number(limit) || 20)),
  });
  return logs.map(formatAutomationLog);
}

/**
 * Background scheduler helper: runs once per day per organization that has
 * automaticAttendanceEnabled: true and hasn't been processed for today yet.
 */
export async function runDailyAutomaticAttendanceSweep() {
  const today = getBusinessAttendanceDate(new Date());
  const orgs = await prisma.organization.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  for (const org of orgs) {
    try {
      const settings = await getOrgHrmsSettings(org.id);
      if (!settings.automaticAttendanceEnabled) continue;

      const alreadyRan = await prisma.attendanceAutomationLog.findFirst({
        where: { organizationId: org.id, runDate: today },
        select: { id: true },
      });
      if (alreadyRan) continue;

      await runAutomaticAttendance({
        organizationId: org.id,
        date: today,
        triggerType: 'SCHEDULED',
      });
    } catch (err) {
      console.error(`[AutoAttendance] Failed for org ${org.id}:`, err.message);
    }
  }
}
