import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';

// Helper: check if a year is a leap year
function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Helper: Calculate next recurrence of an annual date (month-day) relative to reference date
function getNextAnnualDate(sourceDate, referenceDate) {
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);

  const src = new Date(sourceDate);
  const month = src.getMonth();
  const day = src.getDate();

  const currentYear = ref.getFullYear();
  let candidateYear = currentYear;

  // Handle Feb 29 for non-leap years
  let actualDay = day;
  if (month === 1 && day === 29 && !isLeapYear(candidateYear)) {
    actualDay = 28;
  }

  let nextDate = new Date(candidateYear, month, actualDay);
  nextDate.setHours(0, 0, 0, 0);

  // If candidate is already passed for this year, check next year
  if (nextDate < ref) {
    candidateYear += 1;
    actualDay = day;
    if (month === 1 && day === 29 && !isLeapYear(candidateYear)) {
      actualDay = 28;
    }
    nextDate = new Date(candidateYear, month, actualDay);
    nextDate.setHours(0, 0, 0, 0);
  }

  const diffMs = nextDate.getTime() - ref.getTime();
  const daysUntil = Math.round(diffMs / (1000 * 60 * 60 * 24));

  return { nextDate, daysUntil, yearCelebrated: candidateYear };
}

// ─── 1. Get Upcoming Celebrations & Events ─────────────────────────────────────
export async function getUpcomingEvents(orgId, options = {}) {
  const {
    days = 30,
    category,
    referenceDate = new Date().toISOString().slice(0, 10),
    user,
  } = options;

  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);

  const [settings, employees, customEvents, org] = await Promise.all([
    prisma.celebrationSetting.findMany({
      where: { organizationId: orgId, isEnabled: true },
    }),
    prisma.employee.findMany({
      where: { organizationId: orgId, status: 'ACTIVE' },
      include: {
        department: true,
        job: true,
        manager: true,
      },
    }),
    prisma.employeeEvent.findMany({
      where: { organizationId: orgId, optOut: false },
      include: {
        employee: {
          include: { department: true, job: true },
        },
      },
    }),
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true },
    }),
  ]);

  const settingsMap = new Map(settings.map((s) => [s.eventTypeCode, s]));
  const results = [];

  const isHrOrAdmin =
    user?.role === 'ADMIN' ||
    user?.role === 'SYSTEM_ADMIN' ||
    user?.role === 'ORG_ADMIN' ||
    user?.role === 'HR_MANAGER' ||
    user?.role === 'HR_PAYROLL_MANAGER';

  // ── A. Birthdays
  const bdaySetting = settingsMap.get('BIRTHDAY');
  if (bdaySetting && (!category || category === 'CELEBRATION')) {
    for (const emp of employees) {
      if (!emp.dateOfBirth || emp.celebrationOptOut) continue;

      // Privacy check
      const visibility = bdaySetting.visibility || 'PUBLIC';
      if (visibility === 'PRIVATE' && !isHrOrAdmin && user?.employee_id !== emp.id) {
        continue;
      }
      if (
        visibility === 'DEPARTMENT_ONLY' &&
        !isHrOrAdmin &&
        user?.employee_id !== emp.id &&
        user?.department_id !== emp.departmentId
      ) {
        continue;
      }

      const { nextDate, daysUntil, yearCelebrated } = getNextAnnualDate(emp.dateOfBirth, ref);
      if (daysUntil <= Number(days)) {
        const birthYear = new Date(emp.dateOfBirth).getFullYear();
        const turningAge = yearCelebrated - birthYear;

        results.push({
          id: `bday-${emp.id}-${yearCelebrated}`,
          eventTypeCode: 'BIRTHDAY',
          title: `${emp.firstName} ${emp.lastName}'s Birthday`,
          eventType: 'Birthday',
          category: 'CELEBRATION',
          eventDate: nextDate.toISOString().slice(0, 10),
          daysUntil,
          isToday: daysUntil === 0,
          employee: {
            id: emp.id,
            employeeCode: emp.employeeCode,
            name: `${emp.firstName} ${emp.lastName}`,
            department: emp.department?.name || '—',
            departmentId: emp.departmentId,
            jobTitle: emp.job?.name || '—',
          },
          details: {
            turningAge,
            originalDate: emp.dateOfBirth.toISOString().slice(0, 10),
          },
        });
      }
    }
  }

  // ── B. Work Anniversaries
  const anniSetting = settingsMap.get('WORK_ANNIVERSARY');
  if (anniSetting && (!category || category === 'EMPLOYMENT_MILESTONE')) {
    for (const emp of employees) {
      if (!emp.hireDate || emp.celebrationOptOut) continue;

      const visibility = anniSetting.visibility || 'PUBLIC';
      if (visibility === 'PRIVATE' && !isHrOrAdmin && user?.employee_id !== emp.id) {
        continue;
      }
      if (
        visibility === 'DEPARTMENT_ONLY' &&
        !isHrOrAdmin &&
        user?.employee_id !== emp.id &&
        user?.department_id !== emp.departmentId
      ) {
        continue;
      }

      const { nextDate, daysUntil, yearCelebrated } = getNextAnnualDate(emp.hireDate, ref);
      const hireYear = new Date(emp.hireDate).getFullYear();
      const yearsOfService = yearCelebrated - hireYear;

      // Only count if completing at least 1 full year
      if (daysUntil <= Number(days) && yearsOfService > 0) {
        results.push({
          id: `anni-${emp.id}-${yearCelebrated}`,
          eventTypeCode: 'WORK_ANNIVERSARY',
          title: `${emp.firstName} ${emp.lastName}'s ${yearsOfService}-Year Work Anniversary`,
          eventType: 'Work Anniversary',
          category: 'EMPLOYMENT_MILESTONE',
          eventDate: nextDate.toISOString().slice(0, 10),
          daysUntil,
          isToday: daysUntil === 0,
          employee: {
            id: emp.id,
            employeeCode: emp.employeeCode,
            name: `${emp.firstName} ${emp.lastName}`,
            department: emp.department?.name || '—',
            departmentId: emp.departmentId,
            jobTitle: emp.job?.name || '—',
          },
          details: {
            yearsOfService,
            hireDate: emp.hireDate.toISOString().slice(0, 10),
          },
        });
      }
    }
  }

  // ── C. Wedding Anniversaries
  const wedSetting = settingsMap.get('WEDDING_ANNIVERSARY');
  if (wedSetting && (!category || category === 'CELEBRATION')) {
    for (const emp of employees) {
      if (!emp.weddingAnniversary || emp.celebrationOptOut) continue;

      const visibility = wedSetting.visibility || 'PUBLIC';
      if (visibility === 'PRIVATE' && !isHrOrAdmin && user?.employee_id !== emp.id) {
        continue;
      }
      if (
        visibility === 'DEPARTMENT_ONLY' &&
        !isHrOrAdmin &&
        user?.employee_id !== emp.id &&
        user?.department_id !== emp.departmentId
      ) {
        continue;
      }

      const { nextDate, daysUntil, yearCelebrated } = getNextAnnualDate(emp.weddingAnniversary, ref);
      if (daysUntil <= Number(days)) {
        results.push({
          id: `wed-${emp.id}-${yearCelebrated}`,
          eventTypeCode: 'WEDDING_ANNIVERSARY',
          title: `${emp.firstName} ${emp.lastName}'s Wedding Anniversary`,
          eventType: 'Wedding Anniversary',
          category: 'CELEBRATION',
          eventDate: nextDate.toISOString().slice(0, 10),
          daysUntil,
          isToday: daysUntil === 0,
          employee: {
            id: emp.id,
            employeeCode: emp.employeeCode,
            name: `${emp.firstName} ${emp.lastName}`,
            department: emp.department?.name || '—',
            departmentId: emp.departmentId,
            jobTitle: emp.job?.name || '—',
          },
          details: {
            anniversaryDate: emp.weddingAnniversary.toISOString().slice(0, 10),
          },
        });
      }
    }
  }

  // ── D. Custom Employee Events & Compliance Expiries
  for (const cev of customEvents) {
    if (cev.optOut) continue;

    const visibility = cev.visibility || 'PUBLIC';
    if (visibility === 'PRIVATE' && !isHrOrAdmin && user?.employee_id !== cev.employeeId) {
      continue;
    }
    if (
      visibility === 'DEPARTMENT_ONLY' &&
      !isHrOrAdmin &&
      user?.employee_id !== cev.employeeId &&
      user?.department_id !== cev.employee.departmentId
    ) {
      continue;
    }

    let targetDate = new Date(cev.eventDate);
    targetDate.setHours(0, 0, 0, 0);

    let daysUntil = 0;
    if (cev.isRecurring) {
      const annual = getNextAnnualDate(cev.eventDate, ref);
      targetDate = annual.nextDate;
      daysUntil = annual.daysUntil;
    } else {
      const diffMs = targetDate.getTime() - ref.getTime();
      daysUntil = Math.round(diffMs / (1000 * 60 * 60 * 24));
    }

    if (daysUntil >= 0 && daysUntil <= Number(days)) {
      results.push({
        id: cev.id,
        eventTypeCode: cev.eventTypeCode,
        title: cev.title,
        eventType: cev.eventTypeCode.replace(/_/g, ' '),
        category: 'CUSTOM',
        eventDate: targetDate.toISOString().slice(0, 10),
        daysUntil,
        isToday: daysUntil === 0,
        employee: {
          id: cev.employee.id,
          employeeCode: cev.employee.employeeCode,
          name: `${cev.employee.firstName} ${cev.employee.lastName}`,
          department: cev.employee.department?.name || '—',
          departmentId: cev.employee.departmentId,
          jobTitle: cev.employee.job?.name || '—',
        },
        details: {
          notes: cev.notes,
        },
      });
    }
  }

  // Sort chronologically by days until
  results.sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    referenceDate,
    windowDays: Number(days),
    totalUpcoming: results.length,
    events: results,
  };
}

// ─── 2. Celebration Settings Management ───────────────────────────────────────
export async function getCelebrationSettings(orgId) {
  const settings = await prisma.celebrationSetting.findMany({
    where: { organizationId: orgId },
    orderBy: { eventTypeCode: 'asc' },
  });
  const types = await prisma.eventType.findMany({
    where: { OR: [{ organizationId: orgId }, { organizationId: null }] },
    orderBy: { name: 'asc' },
  });

  return { settings, types };
}

export async function updateCelebrationSetting(orgId, eventTypeCode, data) {
  const {
    isEnabled,
    timingDays,
    notifyEmployee,
    notifyAll,
    notifyDepartment,
    notifyManager,
    notifyHr,
    visibility,
    messageTemplate,
    channel,
  } = data;

  return prisma.celebrationSetting.upsert({
    where: {
      organizationId_eventTypeCode: {
        organizationId: orgId,
        eventTypeCode,
      },
    },
    update: {
      isEnabled: isEnabled !== undefined ? isEnabled : undefined,
      timingDays: timingDays !== undefined ? Number(timingDays) : undefined,
      notifyEmployee: notifyEmployee !== undefined ? notifyEmployee : undefined,
      notifyAll: notifyAll !== undefined ? notifyAll : undefined,
      notifyDepartment: notifyDepartment !== undefined ? notifyDepartment : undefined,
      notifyManager: notifyManager !== undefined ? notifyManager : undefined,
      notifyHr: notifyHr !== undefined ? notifyHr : undefined,
      visibility: visibility !== undefined ? visibility : undefined,
      messageTemplate: messageTemplate !== undefined ? messageTemplate : undefined,
      channel: channel !== undefined ? channel : undefined,
    },
    create: {
      organizationId: orgId,
      eventTypeCode,
      isEnabled: isEnabled ?? true,
      timingDays: Number(timingDays || 0),
      notifyEmployee: notifyEmployee ?? true,
      notifyAll: notifyAll ?? true,
      notifyDepartment: notifyDepartment ?? false,
      notifyManager: notifyManager ?? true,
      notifyHr: notifyHr ?? true,
      visibility: visibility || 'PUBLIC',
      messageTemplate,
      channel: channel || 'IN_APP',
    },
  });
}

// ─── 3. Event Types Management (Custom & System) ──────────────────────────────
export async function getEventTypes(orgId) {
  return prisma.eventType.findMany({
    where: {
      OR: [{ organizationId: orgId }, { organizationId: null }],
    },
    orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
  });
}

export async function createEventType(orgId, data) {
  const { code, name, category, description, defaultTimingDays } = data;
  const normalizedCode = (code || name.replace(/[^a-zA-Z0-9]/g, '_')).toUpperCase();

  const existing = await prisma.eventType.findFirst({
    where: { organizationId: orgId, code: normalizedCode },
  });
  if (existing) {
    throw new AppError(409, 'TYPE_EXISTS', 'An event type with this code already exists.');
  }

  return prisma.eventType.create({
    data: {
      organizationId: orgId,
      code: normalizedCode,
      name,
      category: category || 'CUSTOM',
      description,
      defaultTimingDays: Number(defaultTimingDays || 0),
      isSystem: false,
      isActive: true,
    },
  });
}

export async function updateEventType(orgId, id, data) {
  const existing = await prisma.eventType.findUnique({ where: { id } });
  if (!existing || (existing.organizationId && existing.organizationId !== orgId)) {
    throw new AppError(404, 'NOT_FOUND', 'Event type not found.');
  }
  if (existing.isSystem) {
    throw new AppError(403, 'SYSTEM_LOCKED', 'System standard event types cannot be modified.');
  }

  return prisma.eventType.update({
    where: { id },
    data: {
      name: data.name,
      category: data.category,
      description: data.description,
      defaultTimingDays: data.defaultTimingDays !== undefined ? Number(data.defaultTimingDays) : undefined,
      isActive: data.isActive !== undefined ? data.isActive : undefined,
    },
  });
}

export async function deleteEventType(orgId, id) {
  const existing = await prisma.eventType.findUnique({ where: { id } });
  if (!existing || (existing.organizationId && existing.organizationId !== orgId)) {
    throw new AppError(404, 'NOT_FOUND', 'Event type not found.');
  }
  if (existing.isSystem) {
    throw new AppError(403, 'SYSTEM_LOCKED', 'System standard event types cannot be deleted.');
  }

  return prisma.eventType.delete({ where: { id } });
}

// ─── 4. Employee Events Management ───────────────────────────────────────────
export async function listEmployeeEvents(orgId, filter = {}) {
  const { employeeId, search } = filter;
  const where = { organizationId: orgId };
  if (employeeId) where.employeeId = employeeId;
  if (search) {
    where.title = { contains: search, mode: 'insensitive' };
  }

  return prisma.employeeEvent.findMany({
    where,
    include: {
      employee: {
        select: { id: true, firstName: true, lastName: true, employeeCode: true, department: true },
      },
    },
    orderBy: { eventDate: 'asc' },
  });
}

export async function createEmployeeEvent(orgId, data) {
  const { employeeId, eventTypeCode, title, eventDate, isRecurring, visibility, optOut, notes } = data;

  return prisma.employeeEvent.create({
    data: {
      organizationId: orgId,
      employeeId,
      eventTypeCode: eventTypeCode.toUpperCase(),
      title,
      eventDate: new Date(eventDate),
      isRecurring: isRecurring !== false,
      visibility: visibility || 'PUBLIC',
      optOut: !!optOut,
      notes,
    },
  });
}

export async function updateEmployeeEvent(orgId, id, data) {
  const existing = await prisma.employeeEvent.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Event not found.');
  }

  return prisma.employeeEvent.update({
    where: { id },
    data: {
      title: data.title,
      eventDate: data.eventDate ? new Date(data.eventDate) : undefined,
      isRecurring: data.isRecurring !== undefined ? data.isRecurring : undefined,
      visibility: data.visibility,
      optOut: data.optOut !== undefined ? data.optOut : undefined,
      notes: data.notes,
    },
  });
}

export async function deleteEmployeeEvent(orgId, id) {
  const existing = await prisma.employeeEvent.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Event not found.');
  }
  return prisma.employeeEvent.delete({ where: { id } });
}

// ─── 5. Daily Celebration Engine Runner (Idempotent Notification Dispatcher) ──
export async function runCelebrationEngine(orgId, targetDateStr) {
  const targetDate = targetDateStr || new Date().toISOString().slice(0, 10);
  const upcoming = await getUpcomingEvents(orgId, {
    days: 7,
    referenceDate: targetDate,
  });

  const settings = await prisma.celebrationSetting.findMany({
    where: { organizationId: orgId, isEnabled: true },
  });
  const settingsMap = new Map(settings.map((s) => [s.eventTypeCode, s]));

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { id: true, name: true },
  });

  const allOrgUsers = await prisma.user.findMany({
    where: { organizationId: orgId, isActive: true },
    select: { id: true, email: true, role: true, employeeId: true },
  });

  const hrUsers = allOrgUsers.filter((u) =>
    ['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER'].includes(u.role)
  );

  let detectedCount = 0;
  let notificationsDispatched = 0;
  let skippedDuplicates = 0;

  for (const ev of upcoming.events) {
    const setting = settingsMap.get(ev.eventTypeCode);
    if (!setting) continue;

    // Check if today matches the configured notification timing
    // e.g. timingDays === 0 means notify on the day (daysUntil === 0)
    // timingDays === 1 means notify 1 day in advance (daysUntil === 1), etc.
    const timingMatches = ev.daysUntil === (setting.timingDays || 0) || ev.daysUntil === 0;
    if (!timingMatches) continue;

    detectedCount++;

    // Determine target recipient users
    const recipients = new Set();

    // 1. Employee self
    if (setting.notifyEmployee && ev.employee.id) {
      const empUser = allOrgUsers.find((u) => u.employeeId === ev.employee.id);
      if (empUser) recipients.add(empUser.id);
    }

    // 2. Reporting Manager
    if (setting.notifyManager && ev.employee.id) {
      const fullEmp = await prisma.employee.findUnique({
        where: { id: ev.employee.id },
        select: { managerId: true },
      });
      if (fullEmp?.managerId) {
        const mgrUser = allOrgUsers.find((u) => u.employeeId === fullEmp.managerId);
        if (mgrUser) recipients.add(mgrUser.id);
      }
    }

    // 3. Department
    if (setting.notifyDepartment && ev.employee.departmentId) {
      const deptStaff = await prisma.employee.findMany({
        where: { departmentId: ev.employee.departmentId, status: 'ACTIVE' },
        select: { id: true },
      });
      const deptStaffIds = new Set(deptStaff.map((d) => d.id));
      allOrgUsers
        .filter((u) => u.employeeId && deptStaffIds.has(u.employeeId))
        .forEach((u) => recipients.add(u.id));
    }

    // 4. HR Team
    if (setting.notifyHr) {
      hrUsers.forEach((u) => recipients.add(u.id));
    }

    // 5. All staff (if public celebration)
    if (setting.notifyAll && setting.visibility === 'PUBLIC') {
      allOrgUsers.forEach((u) => recipients.add(u.id));
    }

    // Build message template replacement
    let msg =
      setting.messageTemplate ||
      `🎉 Join us in celebrating ${ev.employee.name} for ${ev.eventType}!`;
    msg = msg
      .replace(/\[Employee Name\]/g, ev.employee.name)
      .replace(/\[Company Name\]/g, org?.name || 'Pay365')
      .replace(/\[Department\]/g, ev.employee.department || 'Our Team')
      .replace(/\[Designation\]/g, ev.employee.jobTitle || 'Team Member')
      .replace(/\[Years of Service\]/g, String(ev.details?.yearsOfService || 1))
      .replace(/\[Event Name\]/g, ev.eventType)
      .replace(/\[Event Date\]/g, ev.eventDate);

    // Send notifications strictly deduplicated
    for (const recipientUserId of recipients) {
      const eventKey = `${ev.eventTypeCode}-${ev.eventDate}-${ev.employee.id}`;

      // Check log
      const alreadySent = await prisma.celebrationLog.findUnique({
        where: {
          organizationId_eventKey_recipientId: {
            organizationId: orgId,
            eventKey,
            recipientId: recipientUserId,
          },
        },
      });

      if (alreadySent) {
        skippedDuplicates++;
        continue;
      }

      // Record in-app notification
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: recipientUserId,
          moduleId: 'celebrations',
          title: ev.daysUntil === 0 ? `Today's Celebration: ${ev.title}` : `Upcoming: ${ev.title}`,
          message: msg,
          type: 'CELEBRATION',
          link: '/dashboard',
        },
      });

      // Record celebration log for strict idempotency
      await prisma.celebrationLog.create({
        data: {
          organizationId: orgId,
          eventKey,
          eventDate: new Date(ev.eventDate),
          recipientId: recipientUserId,
          channel: setting.channel || 'IN_APP',
          status: 'SENT',
        },
      });

      notificationsDispatched++;
    }
  }

  return {
    targetDate,
    detectedCount,
    notificationsDispatched,
    skippedDuplicates,
  };
}
