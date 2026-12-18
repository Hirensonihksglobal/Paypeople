import crypto from 'node:crypto';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { getBusinessAttendanceDate } from '../../shared/timezone.js';
import { writeAudit } from '../../shared/audit.js';
import { getOrgHrmsSettings } from '../organizations/hrms-settings.service.js';

async function assertWorkLocationAllowed(organizationId, workLocation) {
  if (!workLocation) return 'OFFICE';
  const loc = String(workLocation).toUpperCase();
  const hrms = await getOrgHrmsSettings(organizationId);
  if (loc === 'HOME' && hrms.workFromHomeEnabled === false) {
    throw new AppError(403, 'FEATURE_DISABLED', 'Work From Home (WFH) is disabled by your organisation.');
  }
  if (loc === 'OFFICE' && hrms.workFromOfficeEnabled === false) {
    throw new AppError(403, 'FEATURE_DISABLED', 'Work From Office (WFO) is disabled by your organisation.');
  }
  if (loc === 'CLIENT' && hrms.clientLocationEnabled === false) {
    throw new AppError(403, 'FEATURE_DISABLED', 'Client Location / On-site is disabled by your organisation.');
  }
  if ((loc === 'OTHER' || loc === 'REMOTE') && hrms.otherLocationEnabled === false) {
    throw new AppError(403, 'FEATURE_DISABLED', 'Other / Remote work location is disabled by your organisation.');
  }
  return loc;
}

async function computeScheduleOvertimeHours(employeeId, attendanceDate, workedHours, linesOverride = null) {
  if (workedHours === null || workedHours === undefined) return 0;
  let lines = linesOverride;
  if (!lines) {
    const emp = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { workingSchedule: { select: { lines: true } } },
    });
    lines = emp?.workingSchedule?.lines || [];
  }
  const jsDay = new Date(attendanceDate).getDay();
  const dayLine = lines.find((l) => l.dayOfWeek === jsDay);
  const scheduledHours = dayLine
    ? Math.max(0, (dayLine.endMinutes - dayLine.startMinutes - dayLine.breakMinutes) / 60)
    : 8;
  return Number(Math.max(0, workedHours - scheduledHours).toFixed(2));
}

function computeWorkedHours(checkIn, checkOut) {
  if (!checkIn || !checkOut) return null;
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return 0;
  return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
}

// Minutes since midnight in the business timezone (Asia/Kolkata).
function istMinutes(date) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const [h, m] = fmt.format(date).split(':').map(Number);
  return h * 60 + m;
}

// Rejects impossible intervals instead of silently clamping to zero hours.
function assertCheckoutAfterCheckin(checkIn, checkOut) {
  if (!checkIn || !checkOut) return;
  if (new Date(checkOut).getTime() <= new Date(checkIn).getTime()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'check_out must be after check_in');
  }
}

// Break minutes for the employee's schedule on the given date's weekday.
async function getBreakHours(employeeId, date) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { workingSchedule: { select: { lines: { select: { dayOfWeek: true, breakMinutes: true } } } } },
  });
  const jsDay = new Date(date).getDay(); // 0 = Sun â€¦ 6 = Sat (matches day_of_week)
  const line = emp?.workingSchedule?.lines?.find((l) => l.dayOfWeek === jsDay);
  return (line?.breakMinutes ?? 0) / 60;
}

const normalizeSessions = (a) => {
  if (Array.isArray(a.sessions) && a.sessions.length > 0) {
    return a.sessions;
  }
  if (a.checkIn) {
    return [
      {
        id: a.id,
        check_in: a.checkIn instanceof Date ? a.checkIn.toISOString() : a.checkIn,
        check_out: a.checkOut ? (a.checkOut instanceof Date ? a.checkOut.toISOString() : a.checkOut) : null,
        worked_hours: a.workedHours !== null ? Number(a.workedHours) : null,
        work_location: a.workLocation || 'OFFICE',
        work_location_note: a.workLocationNote || null,
      },
    ];
  }
  return [];
};

const formatAttendance = (a) => {
  // Effective status: an open record (checked in, never checked out) from a
  // PAST business date is reported as MISSING_CHECKOUT. The stored status is
  // not mutated.
  const isPastOpen =
    a.checkIn && !a.checkOut && a.attendanceDate < getBusinessAttendanceDate(new Date());

  const dateStr = a.attendanceDate instanceof Date
    ? a.attendanceDate.toISOString().slice(0, 10)
    : (typeof a.attendanceDate === 'string' ? a.attendanceDate.slice(0, 10) : a.attendanceDate);

  const sessions = normalizeSessions(a);
  const openSession = sessions.find((s) => !s.check_out) || null;

  return {
    id: a.id,
    employee_id: a.employeeId,
    employee: a.employee
      ? {
          id: a.employee.id,
          employee_code: a.employee.employeeCode,
          first_name: a.employee.firstName,
          last_name: a.employee.lastName,
        }
      : null,
    attendance_date: dateStr,
    check_in: a.checkIn,
    check_out: a.checkOut,
    active_session_open: Boolean(a.checkIn && !a.checkOut),
    active_session_check_in: openSession?.check_in || (a.checkIn && !a.checkOut ? a.checkIn : null),
    session_count: sessions.length,
    sessions,
    worked_hours: a.workedHours !== null ? Number(a.workedHours) : null,
    overtime_hours: Number(a.overtimeHours || 0),
    approved_overtime_hours: a.approvedOvertimeHours !== null && a.approvedOvertimeHours !== undefined ? Number(a.approvedOvertimeHours) : Number(a.overtimeHours || 0),
    overtime_approved: a.overtimeApproved !== false,
    status: isPastOpen ? 'MISSING_CHECKOUT' : a.status,
    source: a.source,
    work_location: a.workLocation || 'OFFICE',
    work_location_note: a.workLocationNote || null,
    is_manual_override: Boolean(a.isManualOverride),
    note: a.note,
    created_at: a.createdAt,
    updated_at: a.updatedAt,
  };
};

export async function listAttendance({
  employee_id,
  manager_employee_id,
  organization_id,
  start_date,
  end_date,
  status,
  source,
  work_location,
  search,
  page = 1,
  limit = 20,
} = {}) {
  const andClauses = [];

  if (organization_id) {
    andClauses.push({ employee: { organizationId: organization_id } });
  }

  const where = {};

  if (employee_id && employee_id !== 'ALL' && employee_id !== 'all') {
    where.employeeId = employee_id;
  } else if (manager_employee_id) {
    andClauses.push({
      employee: {
        OR: [{ id: manager_employee_id }, { managerId: manager_employee_id }],
      },
    });
  }
  if (status && status !== 'ALL' && status !== 'all') {
    where.status = status;
  }
  if (source && source !== 'ALL' && source !== 'all') {
    where.source = source;
  }
  if (work_location && work_location !== 'ALL' && work_location !== 'all') {
    where.workLocation = String(work_location).toUpperCase();
  }

  if (search && search.trim()) {
    const q = search.trim();
    andClauses.push({
      OR: [
        { employee: { firstName: { contains: q, mode: 'insensitive' } } },
        { employee: { lastName: { contains: q, mode: 'insensitive' } } },
        { employee: { employeeCode: { contains: q, mode: 'insensitive' } } },
      ],
    });
  }

  if (andClauses.length) {
    where.AND = andClauses;
  }

  if (start_date || end_date) {
    where.attendanceDate = {};
    if (start_date) where.attendanceDate.gte = getBusinessAttendanceDate(start_date);
    if (end_date) where.attendanceDate.lte = getBusinessAttendanceDate(end_date);
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;
  const orgWhere = organization_id ? { employee: { organizationId: organization_id } } : {};

  const [total, items, statusGroups, totalAll] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ attendanceDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        employee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.attendance.groupBy({
      by: ['status'],
      where: orgWhere,
      _count: { status: true },
    }),
    prisma.attendance.count({ where: orgWhere }),
  ]);

  const statusCounts = {
    ALL: totalAll,
    PRESENT: 0,
    LATE: 0,
    MISSING_CHECKOUT: 0,
    MANUAL_EDIT: 0,
  };
  statusGroups.forEach((g) => {
    if (g.status && statusCounts[g.status] !== undefined) {
      statusCounts[g.status] = g._count.status;
    }
  });

  return {
    items: items.map(formatAttendance),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum) || 1,
    },
    meta: {
      statusCounts,
      totalAll,
    },
  };
}

export async function getAttendanceById(id, organization_id = null) {
  const record = await prisma.attendance.findUnique({
    where: { id },
    include: {
      employee: {
        select: { id: true, organizationId: true, employeeCode: true, firstName: true, lastName: true },
      },
    },
  });

  if (!record || (organization_id && record.employee?.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Attendance record not found');
  }

  return formatAttendance(record);
}

export async function checkIn({ employee_id, organization_id = null, check_in_time, source = 'SELF', work_location = 'OFFICE', work_location_note = null, actorId = null }) {
  const employee = await prisma.employee.findUnique({
    where: { id: employee_id },
    include: { workingSchedule: { include: { lines: true } } },
  });
  if (!employee || (organization_id && employee.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const allowedLocation = await assertWorkLocationAllowed(employee.organizationId, work_location);

  const now = check_in_time ? new Date(check_in_time) : new Date();
  const attendanceDate = getBusinessAttendanceDate(now);

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_attendanceDate: {
        employeeId: employee_id,
        attendanceDate,
      },
    },
  });

  if (existing) {
    // Only reject if the employee currently has an active (unclosed) session.
    if (!existing.checkOut) {
      throw new AppError(409, 'DUPLICATE', 'Employee is already checked in for today. Please check out before checking in again.');
    }

    // If today's entry was pre-filled by Automatic Attendance, convert it to the employee's real live check-in session.
    if (existing.source === 'AUTO' && source === 'SELF') {
      const freshSession = [
        {
          id: crypto.randomUUID(),
          check_in: now.toISOString(),
          check_out: null,
          worked_hours: null,
          work_location: allowedLocation,
          work_location_note: work_location_note || null,
        },
      ];
      const jsDay = now.getDay();
      const dayLine = employee.workingSchedule?.lines?.find((l) => l.dayOfWeek === jsDay);
      const GRACE_MINUTES = 15;
      const status =
        dayLine && istMinutes(now) > dayLine.startMinutes + GRACE_MINUTES
          ? 'LATE'
          : allowedLocation === 'HOME'
          ? 'WORK_FROM_HOME'
          : 'PRESENT';

      const updated = await prisma.attendance.update({
        where: { id: existing.id },
        data: {
          checkIn: now,
          checkOut: null,
          workedHours: null,
          overtimeHours: 0,
          source: 'SELF',
          status,
          sessions: freshSession,
          workLocation: allowedLocation,
          workLocationNote: work_location_note || null,
        },
        include: {
          employee: {
            select: { id: true, employeeCode: true, firstName: true, lastName: true },
          },
        },
      });

      await writeAudit(prisma, {
        actorId,
        action: 'ATTENDANCE_CHECK_IN',
        entity: 'attendance',
        entityId: updated.id,
        payload: { employee_id, work_location: allowedLocation, overrode_auto: true, source },
      });

      return formatAttendance(updated);
    }

    if (check_in_time && now.getTime() <= new Date(existing.checkOut).getTime()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'New check-in time must be after the previous check-out time');
    }

    const baseSessions = normalizeSessions(existing).map((s) => ({ ...s }));
    const nextSessions = [
      ...baseSessions,
      {
        id: crypto.randomUUID(),
        check_in: now.toISOString(),
        check_out: null,
        worked_hours: null,
        work_location: allowedLocation,
        work_location_note: work_location_note || null,
      },
    ];

    const updated = await prisma.attendance.update({
      where: { id: existing.id },
      data: {
        checkOut: null,
        sessions: nextSessions,
        workLocation: allowedLocation,
        ...(work_location_note !== undefined ? { workLocationNote: work_location_note || null } : {}),
      },
      include: {
        employee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
      },
    });

    await writeAudit(prisma, {
      actorId,
      action: 'ATTENDANCE_RE_CHECK_IN',
      entity: 'attendance',
      entityId: updated.id,
      payload: { employee_id, work_location: allowedLocation, session_count: nextSessions.length, source },
    });

    return formatAttendance(updated);
  }

  // Late inference: more than 15 minutes after the schedule's start time.
  const jsDay = now.getDay(); // 0 = Sun â€¦ 6 = Sat (matches day_of_week)
  const dayLine = employee.workingSchedule?.lines?.find((l) => l.dayOfWeek === jsDay);
  const GRACE_MINUTES = 15;
  const status =
    dayLine && istMinutes(now) > dayLine.startMinutes + GRACE_MINUTES
      ? 'LATE'
      : allowedLocation === 'HOME'
      ? 'WORK_FROM_HOME'
      : 'PRESENT';

  const initialSessions = [
    {
      id: crypto.randomUUID(),
      check_in: now.toISOString(),
      check_out: null,
      worked_hours: null,
      work_location: allowedLocation,
      work_location_note: work_location_note || null,
    },
  ];

  let record;
  try {
    record = await prisma.attendance.create({
      data: {
        organizationId: employee.organizationId,
        employeeId: employee_id,
        attendanceDate,
        checkIn: now,
        status,
        source,
        workLocation: allowedLocation,
        workLocationNote: work_location_note || null,
        sessions: initialSessions,
        isManualOverride: source === 'HR',
      },
      include: {
        employee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
      },
    });
  } catch (err) {
    // Lost the race against a concurrent check-in: report 409, not a raw 500.
    if (err.code === 'P2002') {
      throw new AppError(409, 'DUPLICATE', 'Attendance already recorded for today');
    }
    throw err;
  }

  await writeAudit(prisma, {
    actorId,
    action: 'ATTENDANCE_CHECK_IN',
    entity: 'attendance',
    entityId: record.id,
    payload: { employee_id, work_location: allowedLocation, source },
  });

  return formatAttendance(record);
}

export async function checkOut({ employee_id, organization_id = null, check_out_time, work_location, work_location_note, actorId = null }) {
  const now = check_out_time ? new Date(check_out_time) : new Date();
  const attendanceDate = getBusinessAttendanceDate(now);

  const record = await prisma.attendance.findUnique({
    where: {
      employeeId_attendanceDate: {
        employeeId: employee_id,
        attendanceDate,
      },
    },
    include: {
      employee: {
        include: { workingSchedule: { include: { lines: true } } },
      },
    },
  });

  if (!record || (organization_id && record.employee?.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'No check-in record found for today');
  }

  if (record.checkOut) {
    throw new AppError(409, 'STATE_ERROR', 'Employee has already checked out. Check in again to start a new session.');
  }

  const sessions = normalizeSessions(record).map((s) => ({ ...s }));
  const openIdx = sessions.findLastIndex((s) => !s.check_out);
  const activeSessionStart = openIdx >= 0 ? sessions[openIdx].check_in : record.checkIn;

  assertCheckoutAfterCheckin(activeSessionStart, now);

  const allowedLocation = work_location
    ? await assertWorkLocationAllowed(record.employee.organizationId, work_location)
    : (openIdx >= 0 && sessions[openIdx].work_location) || record.workLocation;

  const sessionHours = computeWorkedHours(activeSessionStart, now) ?? 0;

  if (openIdx >= 0) {
    sessions[openIdx] = {
      ...sessions[openIdx],
      check_out: now.toISOString(),
      worked_hours: sessionHours,
      work_location: allowedLocation,
      ...(work_location_note !== undefined ? { work_location_note: work_location_note || null } : {}),
    };
  }

  const breakHours = await getBreakHours(employee_id, attendanceDate);
  let workedHours;
  if (sessions.length <= 1) {
    // Preserve break deduction for a full single continuous shift (>= 5h); short partial sessions keep exact clocked hours.
    workedHours = sessionHours >= 5 ? Math.max(0, Number((sessionHours - breakHours).toFixed(2))) : sessionHours;
  } else {
    // Multi-session day: employee clocked out between sessions (already took break), so sum actual clocked sessions.
    const total = sessions.reduce((acc, s) => acc + Number(s.worked_hours || 0), 0);
    workedHours = Number(total.toFixed(2));
  }

  const overtimeHours = await computeScheduleOvertimeHours(
    employee_id,
    attendanceDate,
    workedHours,
    record.employee.workingSchedule?.lines || []
  );

  const nextStatus =
    record.status === 'LATE'
      ? 'LATE'
      : allowedLocation === 'HOME'
      ? 'WORK_FROM_HOME'
      : 'PRESENT';

  const updated = await prisma.attendance.update({
    where: { id: record.id },
    data: {
      checkOut: now,
      workedHours,
      overtimeHours,
      sessions,
      status: nextStatus,
      ...(work_location ? { workLocation: allowedLocation } : {}),
      ...(work_location_note !== undefined ? { workLocationNote: work_location_note } : {}),
    },
    include: {
      employee: {
        select: { id: true, employeeCode: true, firstName: true, lastName: true },
      },
    },
  });

  if (work_location && work_location !== record.workLocation) {
    await writeAudit(prisma, {
      actorId,
      action: 'ATTENDANCE_LOCATION_CHANGED',
      entity: 'attendance',
      entityId: record.id,
      payload: {
        employee_id,
        work_location_from: record.workLocation,
        work_location_to: allowedLocation,
      },
    });
  }

  return formatAttendance(updated);
}

export async function createManualAttendance(data) {
  const employee = await prisma.employee.findUnique({
    where: { id: data.employee_id },
    include: { workingSchedule: { include: { lines: true } } },
  });
  if (!employee || (data.organization_id && employee.organizationId !== data.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const attendanceDate = getBusinessAttendanceDate(data.attendance_date);
  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_attendanceDate: {
        employeeId: data.employee_id,
        attendanceDate,
      },
    },
  });

  if (existing) {
    throw new AppError(409, 'DUPLICATE', 'Attendance already exists for this date');
  }

  assertCheckoutAfterCheckin(data.check_in, data.check_out);

  const allowedLocation = await assertWorkLocationAllowed(employee.organizationId, data.work_location || 'OFFICE');
  const breakHours = await getBreakHours(data.employee_id, attendanceDate);
  const rawHours = computeWorkedHours(data.check_in, data.check_out);
  const workedHours = rawHours === null ? null : Math.max(0, rawHours - breakHours);
  const overtimeHours = await computeScheduleOvertimeHours(
    data.employee_id,
    attendanceDate,
    workedHours,
    employee.workingSchedule?.lines || []
  );

  const record = await prisma.attendance.create({
    data: {
      organizationId: employee.organizationId,
      employeeId: data.employee_id,
      attendanceDate,
      checkIn: new Date(data.check_in),
      checkOut: data.check_out ? new Date(data.check_out) : null,
      workedHours,
      overtimeHours,
      approvedOvertimeHours: data.approved_overtime_hours !== undefined ? data.approved_overtime_hours : null,
      overtimeApproved: data.overtime_approved !== undefined ? Boolean(data.overtime_approved) : true,
      status: data.status || 'MANUAL_EDIT',
      source: 'HR',
      workLocation: allowedLocation,
      workLocationNote: data.work_location_note || null,
      isManualOverride: true,
      note: data.note || null,
    },
    include: {
      employee: {
        select: { id: true, employeeCode: true, firstName: true, lastName: true },
      },
    },
  });

  await writeAudit(prisma, {
    actorId: data.actorId,
    action: 'ATTENDANCE_MANUAL_CREATED',
    entity: 'attendance',
    entityId: record.id,
    payload: {
      employee_id: data.employee_id,
      attendance_date: data.attendance_date,
      status: record.status,
      work_location: allowedLocation,
      overtime_hours: overtimeHours,
    },
  });

  return formatAttendance(record);
}

export async function updateAttendance(id, data) {
  const existing = await prisma.attendance.findUnique({
    where: { id },
    include: {
      employee: {
        include: { workingSchedule: { include: { lines: true } } },
      },
    },
  });
  if (!existing || (data.organization_id && existing.employee?.organizationId !== data.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Attendance record not found');
  }

  // Manager object-level check: MANAGER can only edit their direct reports (or self)
  if (
    data.actorRole === 'MANAGER' &&
    existing.employee.managerId !== data.actorEmployeeId &&
    existing.employeeId !== data.actorEmployeeId
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Managers can only update attendance for their reporting team');
  }

  const checkIn = data.check_in !== undefined ? new Date(data.check_in) : existing.checkIn;
  const checkOut =
    data.check_out !== undefined
      ? data.check_out
        ? new Date(data.check_out)
        : null
      : existing.checkOut;

  assertCheckoutAfterCheckin(checkIn, checkOut);

  const breakHours = await getBreakHours(existing.employeeId, existing.attendanceDate);
  const rawHours = computeWorkedHours(checkIn, checkOut);
  const workedHours = rawHours === null ? null : Math.max(0, rawHours - breakHours);
  const overtimeHours = await computeScheduleOvertimeHours(
    existing.employeeId,
    existing.attendanceDate,
    workedHours,
    existing.employee?.workingSchedule?.lines || []
  );

  const updateData = {
    checkIn,
    checkOut,
    workedHours,
    overtimeHours,
    status: data.status || 'MANUAL_EDIT',
    isManualOverride: true,
  };

  if (data.note !== undefined) updateData.note = data.note;
  if (data.work_location !== undefined) {
    updateData.workLocation = await assertWorkLocationAllowed(
      existing.employee.organizationId,
      data.work_location
    );
  }
  if (data.work_location_note !== undefined) updateData.workLocationNote = data.work_location_note;
  if (data.overtime_approved !== undefined) updateData.overtimeApproved = Boolean(data.overtime_approved);
  if (data.approved_overtime_hours !== undefined) {
    updateData.approvedOvertimeHours = data.approved_overtime_hours;
  }

  const updated = await prisma.attendance.update({
    where: { id },
    data: updateData,
    include: {
      employee: {
        select: { id: true, employeeCode: true, firstName: true, lastName: true },
      },
    },
  });

  await writeAudit(prisma, {
    actorId: data.actorId,
    action:
      data.work_location !== undefined && data.work_location !== existing.workLocation
        ? 'ATTENDANCE_LOCATION_CHANGED'
        : 'ATTENDANCE_MANUAL_EDITED',
    entity: 'attendance',
    entityId: id,
    payload: {
      employee_id: existing.employeeId,
      status: updateData.status,
      work_location_from: existing.workLocation,
      work_location_to: updated.workLocation,
      overtime_hours: overtimeHours,
    },
  });

  return formatAttendance(updated);
}

// ─── ATTENDANCE MATRIX ────────────────────────────────────────────────────────

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function getAttendanceMatrix({
  start_date,
  end_date,
  employee_id,
  department_id,
  designation_id,
  status,
  work_location,
  search,
  organization_id,
  manager_employee_id,
} = {}) {
  // 1. Resolve date range (default: first to last day of current month in IST)
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  let rangeStart;
  let rangeEnd;

  if (start_date) {
    rangeStart = new Date(`${start_date.slice(0, 10)}T00:00:00.000Z`);
  } else {
    rangeStart = new Date(Date.UTC(currentYear, currentMonth, 1));
  }

  if (end_date) {
    rangeEnd = new Date(`${end_date.slice(0, 10)}T23:59:59.999Z`);
  } else {
    // Last day of month
    const lastDay = new Date(Date.UTC(currentYear, currentMonth + 1, 0)).getUTCDate();
    rangeEnd = new Date(Date.UTC(currentYear, currentMonth, lastDay, 23, 59, 59, 999));
  }

  // Generate date array
  const dates = [];
  const cur = new Date(Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth(), rangeStart.getUTCDate()));
  const end = new Date(Date.UTC(rangeEnd.getUTCFullYear(), rangeEnd.getUTCMonth(), rangeEnd.getUTCDate()));

  while (cur <= end) {
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cur.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    const dayOfWeek = cur.getUTCDay();

    dates.push({
      dateStr,
      dayNum: d,
      dayOfWeek,
      dayOfWeekName: DAY_NAMES[dayOfWeek],
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });

    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  // 2. Fetch holidays in range
  const holidayWhere = {
    holidayDate: {
      gte: new Date(dates[0].dateStr),
      lte: new Date(dates[dates.length - 1].dateStr),
    },
  };
  if (organization_id) {
    holidayWhere.OR = [{ organizationId: organization_id }, { organizationId: null }];
  }

  const holidays = await prisma.holiday.findMany({
    where: holidayWhere,
    orderBy: { holidayDate: 'asc' },
  });

  const holidaysMap = new Map();
  for (const h of holidays) {
    const hStr = h.holidayDate.toISOString().slice(0, 10);
    holidaysMap.set(hStr, h);
  }

  // 3. Fetch employees
  const empWhere = {};
  if (organization_id) empWhere.organizationId = organization_id;
  if (employee_id) empWhere.id = employee_id;
  if (manager_employee_id) {
    empWhere.OR = [{ id: manager_employee_id }, { managerId: manager_employee_id }];
  }
  if (department_id) empWhere.departmentId = department_id;
  if (designation_id) empWhere.jobId = designation_id;
  if (status) {
    empWhere.status = status;
  } else {
    empWhere.status = { not: 'TERMINATED' };
  }
  if (search) {
    empWhere.AND = [
      ...(empWhere.AND || []),
      {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { employeeCode: { contains: search, mode: 'insensitive' } },
        ],
      },
    ];
  }

  const employees = await prisma.employee.findMany({
    where: empWhere,
    orderBy: [{ employeeCode: 'asc' }],
    include: {
      department: { select: { id: true, name: true, code: true } },
      job: { select: { id: true, name: true } },
      workingSchedule: {
        include: {
          lines: true,
        },
      },
    },
  });

  const employeeIds = employees.map((e) => e.id);

  // 4. Fetch attendances for these employees in range
  const attendances = await prisma.attendance.findMany({
    where: {
      employeeId: { in: employeeIds },
      attendanceDate: {
        gte: new Date(dates[0].dateStr),
        lte: new Date(dates[dates.length - 1].dateStr),
      },
    },
    orderBy: { attendanceDate: 'asc' },
  });

  const attendanceMap = new Map();
  for (const a of attendances) {
    const aStr = a.attendanceDate.toISOString().slice(0, 10);
    attendanceMap.set(`${a.employeeId}_${aStr}`, a);
  }

  // 5. Fetch approved leaves for these employees overlapping range
  const leaves = await prisma.timeOffRequest.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: 'APPROVED',
      dateFrom: { lte: new Date(dates[dates.length - 1].dateStr) },
      dateTo: { gte: new Date(dates[0].dateStr) },
    },
    include: {
      type: true,
    },
  });

  // 6. Build matrix rows & totals
  const rows = [];
  const totals = {
    presentDays: 0,
    offDays: 0,
    workingDays: 0,
    absentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    halfDays: 0,
    lateDays: 0,
    overtimeHours: 0,
    wfhDays: 0,
  };

  for (const emp of employees) {
    // Schedule lines (default to Mon-Fri if no schedule assigned)
    const scheduleDays = new Set(
      (emp.workingSchedule?.lines || []).map((l) => l.dayOfWeek)
    );
    const hasExplicitSchedule = scheduleDays.size > 0;

    let rowPresentDays = 0;
    let rowOffDays = 0;
    let rowWorkingDays = 0;
    let rowAbsentDays = 0;
    let rowPaidLeaveDays = 0;
    let rowUnpaidLeaveDays = 0;
    let rowHalfDays = 0;
    let rowLateDays = 0;
    let rowOvertimeHours = 0;
    let rowWfhDays = 0;

    const cells = [];

    for (const d of dates) {
      const { dateStr, dayOfWeek, dayOfWeekName } = d;
      const isScheduledWorkingDay = hasExplicitSchedule
        ? scheduleDays.has(dayOfWeek)
        : dayOfWeek >= 1 && dayOfWeek <= 5;
      const isWeeklyOff = !isScheduledWorkingDay;
      const holiday = holidaysMap.get(dateStr);

      // Compute off-day vs working day without double-counting coinciding weekly-off + holiday
      const isOffDay = isWeeklyOff || Boolean(holiday);
      if (isOffDay) {
        rowOffDays += 1;
      } else {
        rowWorkingDays += 1;
      }

      const att = attendanceMap.get(`${emp.id}_${dateStr}`);
      const curDate = new Date(`${dateStr}T00:00:00.000Z`);
      const leave = leaves.find(
        (l) =>
          l.employeeId === emp.id &&
          new Date(l.dateFrom) <= curDate &&
          new Date(l.dateTo) >= curDate
      );

      let indicator = '—';
      let label = 'Scheduled';
      let checkInTime = null;
      let checkOutTime = null;
      let workedHours = null;
      let overtimeHours = 0;
      let lateMinutes = 0;
      let remarks = null;

      if (att && att.status === 'ON_LEAVE') {
        const leaveType = leave?.type;
        const isUnpaid =
          leaveType?.code === 'LWP' ||
          leaveType?.requiresAllocation === false ||
          (leaveType?.name && leaveType.name.toLowerCase().includes('unpaid')) ||
          (att.note && att.note.toLowerCase().includes('unpaid'));

        if (isUnpaid) {
          indicator = 'UL';
          label = `Unpaid Leave (${leaveType?.name || 'Unpaid'})`;
          rowUnpaidLeaveDays += 1;
        } else {
          indicator = 'LV';
          label = `Approved Leave (${leaveType?.name || 'Paid'})`;
          rowPaidLeaveDays += 1;
        }
        remarks = att.note || leave?.reason || 'Approved Leave';
      } else if (att) {
        checkInTime = att.checkIn ? new Date(att.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
        checkOutTime = att.checkOut ? new Date(att.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
        workedHours = att.workedHours !== null ? Number(att.workedHours) : null;
        overtimeHours = Number(att.overtimeHours || 0);
        remarks = att.note;

        rowOvertimeHours += overtimeHours;

        if (att.status === 'HALF_DAY' || (workedHours !== null && workedHours > 0 && workedHours < 5)) {
          indicator = 'H';
          label = 'Half Day';
          rowHalfDays += 1;
          rowPresentDays += 0.5;
        } else if (att.status === 'WORK_FROM_HOME' || (att.note && att.note.toLowerCase().includes('wfh'))) {
          indicator = 'WFH';
          label = 'Work From Home';
          rowWfhDays += 1;
          rowPresentDays += 1;
        } else if (att.status === 'LATE') {
          indicator = 'L';
          label = 'Late';
          lateMinutes = 30; // standard flagged late interval
          rowLateDays += 1;
          rowPresentDays += 1;
        } else if (att.status === 'MISSING_CHECKOUT' || (!att.checkOut && dateStr < todayStr)) {
          indicator = 'M';
          label = 'Missing Punch';
          rowPresentDays += 1;
        } else if (overtimeHours > 0) {
          indicator = 'OT';
          label = `Overtime (${overtimeHours}h)`;
          rowPresentDays += 1;
        } else if (att.workLocation === 'HOME') {
          indicator = 'WFH';
          label = 'Work From Home';
          rowWfhDays += 1;
          rowPresentDays += 1;
        } else {
          indicator = 'P';
          label = 'Present';
          rowPresentDays += 1;
        }
      } else if (leave) {
        const isUnpaid =
          leave.type.code === 'LWP' ||
          leave.type.requiresAllocation === false ||
          leave.type.name.toLowerCase().includes('unpaid');

        if (isUnpaid) {
          indicator = 'UL';
          label = `Unpaid Leave (${leave.type.name})`;
          rowUnpaidLeaveDays += 1;
        } else {
          indicator = 'LV';
          label = `Approved Leave (${leave.type.name})`;
          rowPaidLeaveDays += 1;
        }
        remarks = leave.reason || leave.type.name;
      } else if (holiday) {
        indicator = 'HO';
        label = `Holiday: ${holiday.name}`;
        remarks = holiday.name;
      } else if (isWeeklyOff) {
        indicator = 'WO';
        label = 'Weekly Off';
      } else if (dateStr < todayStr) {
        // Working day in the past with no attendance and no approved leave
        indicator = 'A';
        label = 'Absent';
        rowAbsentDays += 1;
      } else {
        indicator = '—';
        label = 'Upcoming Working Day';
      }

      cells.push({
        attendanceId: att?.id || null,
        date: dateStr,
        dayOfWeek,
        dayOfWeekName,
        indicator,
        label,
        checkIn: checkInTime,
        checkOut: checkOutTime,
        workedHours,
        overtimeHours,
        approvedOvertimeHours: att ? Number(att.approvedOvertimeHours ?? att.overtimeHours ?? 0) : 0,
        overtimeApproved: att ? att.overtimeApproved !== false : true,
        lateMinutes,
        source: att?.source || null,
        isManualOverride: Boolean(att?.isManualOverride),
        workLocation: att ? (att.workLocation || 'OFFICE') : null,
        workLocationNote: att?.workLocationNote || null,
        matchesLocationFilter:
          !work_location ||
          work_location === 'ALL' ||
          (att && (att.workLocation || 'OFFICE') === String(work_location).toUpperCase()),
        remarks,
      });
    }

    const rowSummary = {
      presentDays: rowPresentDays,
      offDays: rowOffDays,
      workingDays: rowWorkingDays,
      absentDays: rowAbsentDays,
      paidLeaveDays: rowPaidLeaveDays,
      unpaidLeaveDays: rowUnpaidLeaveDays,
      halfDays: rowHalfDays,
      lateDays: rowLateDays,
      overtimeHours: Number(rowOvertimeHours.toFixed(2)),
      wfhDays: rowWfhDays,
    };

    // Accumulate bottom totals
    totals.presentDays += rowPresentDays;
    totals.offDays += rowOffDays;
    totals.workingDays += rowWorkingDays;
    totals.absentDays += rowAbsentDays;
    totals.paidLeaveDays += rowPaidLeaveDays;
    totals.unpaidLeaveDays += rowUnpaidLeaveDays;
    totals.halfDays += rowHalfDays;
    totals.lateDays += rowLateDays;
    totals.overtimeHours += rowOvertimeHours;
    totals.wfhDays += rowWfhDays;

    rows.push({
      employee: {
        id: emp.id,
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        fullName: `${emp.firstName} ${emp.lastName}`.trim(),
        departmentName: emp.department?.name || '—',
        departmentCode: emp.department?.code || '',
        jobTitle: emp.job?.name || '—',
        status: emp.status,
      },
      cells,
      summary: rowSummary,
    });
  }

  totals.overtimeHours = Number(totals.overtimeHours.toFixed(2));

  const legend = [
    { code: 'P', name: 'Present', color: '#10b981', description: 'Full day attended' },
    { code: 'A', name: 'Absent', color: '#ef4444', description: 'Unexcused scheduled absence' },
    { code: 'L', name: 'Late', color: '#f59e0b', description: 'Late arrival' },
    { code: 'H', name: 'Half Day', color: '#8b5cf6', description: '0.5 present day' },
    { code: 'WO', name: 'Weekly Off', color: '#64748b', description: 'Scheduled weekly day off' },
    { code: 'HO', name: 'Holiday', color: '#06b6d4', description: 'Official organization holiday' },
    { code: 'LV', name: 'Leave (Paid)', color: '#3b82f6', description: 'Approved paid leave' },
    { code: 'UL', name: 'Unpaid Leave', color: '#dc2626', description: 'Leave without pay' },
    { code: 'WFH', name: 'Work From Home', color: '#059669', description: 'Remote work approved' },
    { code: 'OT', name: 'Overtime', color: '#d97706', description: 'Overtime hours logged' },
    { code: 'M', name: 'Missing Punch', color: '#ea580c', description: 'Missing check-out punch' },
    { code: '—', name: 'Scheduled', color: '#94a3b8', description: 'Upcoming calendar date' },
  ];

  return {
    dates,
    rows,
    totals,
    legend,
    meta: {
      startDate: dates[0]?.dateStr,
      endDate: dates[dates.length - 1]?.dateStr,
      totalEmployees: employees.length,
      totalDates: dates.length,
    },
  };
}

export async function getAttendanceReport({
  period_type = 'monthly',
  start_date,
  end_date,
  work_location,
  department_id,
  organization_id,
  manager_employee_id,
} = {}) {
  const now = new Date();
  let rangeStart;
  let rangeEnd;

  if (start_date && end_date) {
    rangeStart = getBusinessAttendanceDate(start_date);
    rangeEnd = getBusinessAttendanceDate(end_date);
  } else if (period_type === 'daily') {
    rangeStart = getBusinessAttendanceDate(now);
    rangeEnd = rangeStart;
  } else if (period_type === 'weekly') {
    const endD = getBusinessAttendanceDate(now);
    const startD = new Date(endD);
    startD.setUTCDate(startD.getUTCDate() - 6);
    rangeStart = startD;
    rangeEnd = endD;
  } else {
    rangeStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    rangeEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0));
  }

  const where = {
    attendanceDate: { gte: rangeStart, lte: rangeEnd },
  };
  if (work_location && work_location !== 'ALL') {
    where.workLocation = String(work_location).toUpperCase();
  }
  const empFilter = {};
  if (organization_id) empFilter.organizationId = organization_id;
  if (department_id && department_id !== 'ALL') empFilter.departmentId = department_id;
  if (manager_employee_id) {
    empFilter.OR = [{ id: manager_employee_id }, { managerId: manager_employee_id }];
  }
  if (Object.keys(empFilter).length > 0) {
    where.employee = empFilter;
  }

  const records = await prisma.attendance.findMany({
    where,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ attendanceDate: 'desc' }, { createdAt: 'desc' }],
  });

  const locationBreakdown = { OFFICE: 0, HOME: 0, CLIENT: 0, OTHER: 0, REMOTE: 0 };
  const sourceBreakdown = { SELF: 0, HR: 0, AUTO: 0 };
  const byBucketMap = new Map();
  let totalWorkedHours = 0;
  let totalOvertimeHours = 0;

  for (const r of records) {
    const loc = (r.workLocation || 'OFFICE').toUpperCase();
    locationBreakdown[loc] = (locationBreakdown[loc] || 0) + 1;
    const src = r.source || 'SELF';
    sourceBreakdown[src] = (sourceBreakdown[src] || 0) + 1;

    const worked = Number(r.workedHours || 0);
    const ot = Number(r.overtimeHours || 0);
    totalWorkedHours += worked;
    totalOvertimeHours += ot;

    const dateStr = r.attendanceDate.toISOString().slice(0, 10);
    if (!byBucketMap.has(dateStr)) {
      byBucketMap.set(dateStr, {
        date: dateStr,
        total: 0,
        OFFICE: 0,
        HOME: 0,
        CLIENT: 0,
        OTHER: 0,
        worked_hours: 0,
        overtime_hours: 0,
      });
    }
    const bucket = byBucketMap.get(dateStr);
    bucket.total += 1;
    if (loc === 'HOME') bucket.HOME += 1;
    else if (loc === 'CLIENT') bucket.CLIENT += 1;
    else if (loc === 'OTHER' || loc === 'REMOTE') bucket.OTHER += 1;
    else bucket.OFFICE += 1;
    bucket.worked_hours = Number((bucket.worked_hours + worked).toFixed(2));
    bucket.overtime_hours = Number((bucket.overtime_hours + ot).toFixed(2));
  }

  return {
    period_type,
    start_date: rangeStart.toISOString().slice(0, 10),
    end_date: rangeEnd.toISOString().slice(0, 10),
    totals: {
      records: records.length,
      worked_hours: Number(totalWorkedHours.toFixed(2)),
      overtime_hours: Number(totalOvertimeHours.toFixed(2)),
      location_breakdown: locationBreakdown,
      source_breakdown: sourceBreakdown,
    },
    timeline: Array.from(byBucketMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    records: records.slice(0, 200).map(formatAttendance),
  };
}
