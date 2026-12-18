import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';

const formatType = (t) => ({
  id: t.id,
  name: t.name,
  code: t.code,
  unit: t.unit,
  requires_allocation: t.requiresAllocation,
  allows_request: t.allowsRequest,
  color: t.color,
  is_active: t.isActive,
  created_at: t.createdAt,
  updated_at: t.updatedAt,
});

const formatAllocation = (a) => ({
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
  type_id: a.typeId,
  type: a.type ? { id: a.type.id, name: a.type.name, code: a.type.code } : null,
  valid_from: a.validFrom,
  valid_to: a.validTo,
  allocated_days: Number(a.allocatedDays),
  taken_days: Number(a.takenDays),
  remaining_days: Number(a.allocatedDays) - Number(a.takenDays),
  status: a.status,
  created_at: a.createdAt,
  updated_at: a.updatedAt,
});

const formatRequest = (r) => ({
  id: r.id,
  employee_id: r.employeeId,
  employee: r.employee
    ? {
        id: r.employee.id,
        employee_code: r.employee.employeeCode,
        first_name: r.employee.firstName,
        last_name: r.employee.lastName,
      }
    : null,
  type_id: r.typeId,
  type: r.type ? { id: r.type.id, name: r.type.name, code: r.type.code } : null,
  date_from: r.dateFrom,
  date_to: r.dateTo,
  days: Number(r.days),
  status: r.status,
  reason: r.reason,
  approver_id: r.approverId,
  decided_at: r.decidedAt,
  refusal_reason: r.refusalReason,
  created_at: r.createdAt,
  updated_at: r.updatedAt,
});

// --- Leave Types ---
export async function listTypes({ organization_id } = {}) {
  const types = await prisma.timeOffType.findMany({
    where: {
      isActive: true,
      ...(organization_id ? { organizationId: organization_id } : {}),
    },
    orderBy: { name: 'asc' },
  });
  return types.map(formatType);
}

export async function createType(data, actorId, organization_id = null) {
  const existing = await prisma.timeOffType.findFirst({
    where: {
      ...(organization_id ? { organizationId: organization_id } : {}),
      OR: [{ code: data.code }, { name: data.name }],
    },
  });
  if (existing) {
    throw new AppError(409, 'DUPLICATE', 'Time off type name or code already exists');
  }

  const type = await prisma.timeOffType.create({
    data: {
      organizationId: organization_id || null,
      name: data.name,
      code: data.code,
      unit: data.unit,
      requiresAllocation: data.requires_allocation ?? true,
      allowsRequest: data.allows_request ?? true,
      color: data.color || null,
      isActive: true,
    },
  });

  await writeAudit(prisma, {
    actorId,
    action: 'TIMEOFF_TYPE_CREATED',
    entity: 'time_off_type',
    entityId: type.id,
    payload: { code: type.code, name: type.name },
  });

  return formatType(type);
}

// --- Allocations ---
export async function listAllocations({ employee_id, type_id, status, organization_id } = {}) {
  const where = {};
  if (employee_id) where.employeeId = employee_id;
  if (type_id) where.typeId = type_id;
  if (status) where.status = status;
  if (organization_id) {
    where.employee = { organizationId: organization_id };
  }

  const allocations = await prisma.timeOffAllocation.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      type: { select: { id: true, name: true, code: true } },
    },
  });

  return allocations.map(formatAllocation);
}

export async function createAllocation(data, actorId, organization_id = null) {
  const employee = await prisma.employee.findUnique({ where: { id: data.employee_id } });
  if (!employee || (organization_id && employee.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const type = await prisma.timeOffType.findUnique({ where: { id: data.type_id } });
  if (!type || (organization_id && type.organizationId && type.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Time off type not found');
  }

  const allocation = await prisma.timeOffAllocation.create({
    data: {
      organizationId: employee.organizationId || organization_id,
      employeeId: data.employee_id,
      typeId: data.type_id,
      validFrom: new Date(data.valid_from),
      validTo: new Date(data.valid_to),
      allocatedDays: data.allocated_days,
      takenDays: 0,
      status: data.status || 'APPROVED',
    },
    include: {
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      type: { select: { id: true, name: true, code: true } },
    },
  });

  await writeAudit(prisma, {
    actorId,
    action: 'TIMEOFF_ALLOCATION_CREATED',
    entity: 'time_off_allocation',
    entityId: allocation.id,
    payload: { employee_id: data.employee_id, type_code: type.code, allocated_days: Number(data.allocated_days) },
  });

  return formatAllocation(allocation);
}

// --- Requests ---
export async function listRequests({ employee_id, type_id, status, date_from, date_to, organization_id } = {}) {
  const where = {};
  if (employee_id) where.employeeId = employee_id;
  if (type_id) where.typeId = type_id;
  if (status) where.status = status;
  if (organization_id) {
    where.employee = { organizationId: organization_id };
  }

  if (date_from || date_to) {
    if (date_from) where.dateFrom = { gte: new Date(date_from) };
    if (date_to) where.dateTo = { lte: new Date(date_to) };
  }

  const requests = await prisma.timeOffRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      type: { select: { id: true, name: true, code: true } },
    },
  });

  return requests.map(formatRequest);
}

// A-02: the authoritative leave amount is computed server-side.
// DAYS unit: inclusive calendar days in the range, counted only on weekdays the
// employee's working schedule covers (all days when no schedule/lines exist).
function computeRequestedDays(rangeStart, rangeEnd, scheduleDays) {
  let count = 0;
  const cursor = new Date(
    Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth(), rangeStart.getUTCDate())
  );
  const last = new Date(
    Date.UTC(rangeEnd.getUTCFullYear(), rangeEnd.getUTCMonth(), rangeEnd.getUTCDate())
  );
  while (cursor <= last) {
    if (scheduleDays.size === 0 || scheduleDays.has(cursor.getUTCDay())) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export async function createRequest(data, actor) {
  const employee = await prisma.employee.findUnique({
    where: { id: data.employee_id },
    include: { workingSchedule: { include: { lines: true } } },
  });
  if (!employee || (actor?.organizationId && employee.organizationId !== actor.organizationId)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const type = await prisma.timeOffType.findUnique({ where: { id: data.type_id } });
  if (!type || (type.organizationId && type.organizationId !== employee.organizationId)) {
    throw new AppError(404, 'NOT_FOUND', 'Time off type not found');
  }
  if (!type.allowsRequest) {
    throw new AppError(400, 'VALIDATION_ERROR', 'This time off type does not accept employee requests');
  }

  const dateFrom = new Date(data.date_from);
  const dateTo = new Date(data.date_to);

  if (type.unit === 'HOURS') {
    // No hour-based request rules exist yet (no duration field in the schema);
    // reject honestly rather than inventing semantics.
    throw new AppError(422, 'UNPROCESSABLE', 'Hour-based time off requests are not supported yet');
  }

  const scheduleDays = new Set(
    (employee.workingSchedule?.lines ?? []).map((line) => line.dayOfWeek)
  );
  // A-02: the authoritative value comes from the server, never the client.
  const days = computeRequestedDays(dateFrom, dateTo, scheduleDays);
  if (days <= 0) {
    throw new AppError(422, 'UNPROCESSABLE', 'Date range contains no working days');
  }

  const overlap = await assertOverlapExists(employee.id, type.id, dateFrom, dateTo);
  if (overlap) {
    throw new AppError(
      422,
      'UNPROCESSABLE',
      `Request overlaps an existing ${overlap.status.toLowerCase()} leave request`
    );
  }

  // Balance verification if allocation is required (using server-computed days).
  if (type.requiresAllocation) {
    const activeAllocations = await prisma.timeOffAllocation.findMany({
      where: {
        employeeId: data.employee_id,
        typeId: data.type_id,
        status: 'APPROVED',
        validFrom: { lte: dateTo },
        validTo: { gte: dateFrom },
      },
    });

    const totalAllocated = activeAllocations.reduce((acc, a) => acc + Number(a.allocatedDays), 0);
    const totalTaken = activeAllocations.reduce((acc, a) => acc + Number(a.takenDays), 0);
    const availableBalance = totalAllocated - totalTaken;

    if (days > availableBalance) {
      throw new AppError(
        409,
        'INSUFFICIENT_BALANCE',
        `Insufficient leave balance. Requested: ${days} days, Available: ${availableBalance} days`
      );
    }
  }

  const request = await prisma.timeOffRequest.create({
    data: {
      organizationId: employee.organizationId,
      employeeId: data.employee_id,
      typeId: data.type_id,
      dateFrom,
      dateTo,
      days,
      status: 'TO_APPROVE',
      reason: data.reason || null,
    },
    include: {
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      type: { select: { id: true, name: true, code: true } },
    },
  });

  await writeAudit(prisma, {
    actorId: actor.id,
    action: 'TIMEOFF_REQUEST_CREATED',
    entity: 'time_off_request',
    entityId: request.id,
    payload: { employee_id: data.employee_id, days, date_from: data.date_from, date_to: data.date_to },
  });

  // Notify reporting manager if assigned
  if (employee.managerId) {
    const managerUser = await prisma.user.findFirst({
      where: { employeeId: employee.managerId },
    });
    if (managerUser) {
      await prisma.notification.create({
        data: {
          organizationId: employee.organizationId || actor.organizationId || '00000000-0000-0000-0000-000000000001',
          userId: managerUser.id,
          moduleId: 'timeoff',
          title: `Leave Request from ${employee.firstName} ${employee.lastName}`,
          message: `${employee.firstName} ${employee.lastName} requested ${days} day(s) of ${type.name} (${data.date_from} to ${data.date_to})`,
          type: 'WARNING',
          link: '/time-off/approvals',
        },
      });
    }
  }

  return formatRequest(request);
}

async function assertOverlapExists(employeeId, typeId, dateFrom, dateTo) {
  return prisma.timeOffRequest.findFirst({
    where: {
      employeeId,
      typeId,
      status: { in: ['TO_APPROVE', 'APPROVED'] },
      dateFrom: { lte: dateTo },
      dateTo: { gte: dateFrom },
    },
  });
}

// A-03/A-04: approve is one transaction with a conditional status claim,
// atomic balance-guarded allocation deduction, ledger transaction, attendance sync, and notification.
export async function approveRequest(id, approverUser) {
  const request = await prisma.timeOffRequest.findUnique({
    where: { id },
    include: {
      type: true,
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          managerId: true,
          organizationId: true,
        },
      },
    },
  });

  if (!request || (approverUser.organizationId && request.employee?.organizationId !== approverUser.organizationId && approverUser.role !== 'SYSTEM_ADMIN')) {
    throw new AppError(404, 'NOT_FOUND', 'Time off request not found');
  }

  if (approverUser.employee_id && request.employeeId === approverUser.employee_id) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot approve your own leave request');
  }

  // Manager authorization check: regular manager can only approve direct reports
  const isHighRole = ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'SYSTEM_ADMIN'].includes(approverUser.role);
  if (!isHighRole) {
    if (!approverUser.employee_id || request.employee.managerId !== approverUser.employee_id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only approve leave requests for your direct reports');
    }
  }

  return prisma.$transaction(async (tx) => {
    // 1. Claim the request atomically
    const claim = await tx.timeOffRequest.updateMany({
      where: { id, status: 'TO_APPROVE' },
      data: {
        status: 'APPROVED',
        approverId: approverUser.id || null,
        decidedAt: new Date(),
      },
    });
    if (claim.count === 0) {
      const current = await tx.timeOffRequest.findUnique({ where: { id } });
      throw new AppError(
        409,
        'STATE_ERROR',
        current ? `Request is already ${current.status.toLowerCase()}` : 'Request not found'
      );
    }

    // 2. Deduct balance with a single atomic, balance-guarded update if allocation required
    let allocationSummary = null;
    let balanceAfterDeduction = 0;

    if (request.type.requiresAllocation) {
      const allocations = await tx.timeOffAllocation.findMany({
        where: {
          employeeId: request.employeeId,
          typeId: request.typeId,
          status: 'APPROVED',
          validFrom: { lte: request.dateTo },
          validTo: { gte: request.dateFrom },
        },
        orderBy: [{ validFrom: 'asc' }, { createdAt: 'asc' }],
      });

      const allocation = allocations.find(
        (a) => Number(a.allocatedDays) - Number(a.takenDays) >= Number(request.days)
      ) || null;

      if (!allocation) {
        throw new AppError(
          409,
          'INSUFFICIENT_BALANCE',
          `Insufficient leave balance. Requested: ${Number(request.days)} days`
        );
      }

      const deducted = await tx.$executeRaw`
        UPDATE time_off_allocations
        SET taken_days = taken_days + ${request.days}::numeric,
            updated_at = now()
        WHERE id = ${allocation.id}::uuid
          AND taken_days + ${request.days}::numeric <= allocated_days
      `;
      if (deducted === 0) {
        throw new AppError(
          409,
          'INSUFFICIENT_BALANCE',
          `Insufficient leave balance. Requested: ${Number(request.days)} days`
        );
      }

      const fresh = await tx.timeOffAllocation.findUnique({ where: { id: allocation.id } });
      balanceAfterDeduction = Number(fresh.allocatedDays) - Number(fresh.takenDays);
      allocationSummary = {
        id: fresh.id,
        allocated_days: Number(fresh.allocatedDays),
        taken_days: Number(fresh.takenDays),
        remaining: balanceAfterDeduction,
      };
    }

    // 3. Write immutable LeaveLedger transaction
    if (tx.leaveLedger?.create) {
      await tx.leaveLedger.create({
        data: {
          organizationId: request.employee?.organizationId,
          employeeId: request.employeeId,
          typeId: request.typeId,
          transactionDate: new Date(),
          transactionType: 'UTILIZED',
          amount: -Number(request.days),
          balanceAfter: balanceAfterDeduction,
          referenceId: request.id,
          notes: `Approved leave: ${request.reason || request.type.name} (${request.dateFrom.toISOString().slice(0, 10)} to ${request.dateTo.toISOString().slice(0, 10)})`,
        },
      });
    }

    // 4. Mark attendance as ON_LEAVE so employee is never marked absent
    if (tx.attendance?.upsert) {
      const cur = new Date(request.dateFrom);
      const end = new Date(request.dateTo);
      while (cur <= end) {
        const attDate = new Date(cur);
        await tx.attendance.upsert({
          where: {
            employeeId_attendanceDate: {
              employeeId: request.employeeId,
              attendanceDate: attDate,
            },
          },
          update: {
            status: 'ON_LEAVE',
            note: `Approved Leave: ${request.type.name}`,
          },
          create: {
            organizationId: request.employee?.organizationId,
            employeeId: request.employeeId,
            attendanceDate: attDate,
            checkIn: attDate,
            status: 'ON_LEAVE',
            source: 'HR',
            note: `Approved Leave: ${request.type.name}`,
          },
        });
        cur.setDate(cur.getDate() + 1);
      }
    }

    // 5. Send in-app notification to employee
    if (tx.user?.findFirst && tx.notification?.create) {
      const empUser = await tx.user.findFirst({ where: { employeeId: request.employeeId } });
      if (empUser) {
        await tx.notification.create({
          data: {
            organizationId: request.employee?.organizationId || '00000000-0000-0000-0000-000000000001',
            userId: empUser.id,
            moduleId: 'timeoff',
            title: 'Leave Request Approved',
            message: `Your request for ${Number(request.days)} day(s) of ${request.type.name} has been approved.`,
            type: 'SUCCESS',
            link: '/time-off',
          },
        });
      }
    }

    // 6. Audit
    await writeAudit(tx, {
      actorId: approverUser.id,
      action: 'TIMEOFF_REQUEST_APPROVED',
      entity: 'time_off_request',
      entityId: id,
      payload: { employee_id: request.employeeId, days: Number(request.days), approver: approverUser.email },
    });

    const approved = await tx.timeOffRequest.findUnique({
      where: { id },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        type: { select: { id: true, name: true, code: true } },
      },
    });

    return { request: formatRequest(approved), allocation: allocationSummary };
  });
}

export async function refuseRequest(id, approverUser, refusalReason) {
  const request = await prisma.timeOffRequest.findUnique({
    where: { id },
    include: {
      type: true,
      employee: {
        select: { id: true, firstName: true, lastName: true, employeeCode: true, managerId: true, organizationId: true },
      },
    },
  });
  if (!request || (approverUser.organizationId && request.employee?.organizationId !== approverUser.organizationId && approverUser.role !== 'SYSTEM_ADMIN')) {
    throw new AppError(404, 'NOT_FOUND', 'Time off request not found');
  }

  if (approverUser.employee_id && request.employeeId === approverUser.employee_id) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot refuse your own leave request');
  }

  const isHighRole = ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'SYSTEM_ADMIN'].includes(approverUser.role);
  if (!isHighRole) {
    if (!approverUser.employee_id || request.employee.managerId !== approverUser.employee_id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only review leave requests for your direct reports');
    }
  }

  return prisma.$transaction(async (tx) => {
    const claim = await tx.timeOffRequest.updateMany({
      where: { id, status: 'TO_APPROVE' },
      data: {
        status: 'REFUSED',
        approverId: approverUser.id || null,
        decidedAt: new Date(),
        refusalReason: refusalReason || null,
      },
    });
    if (claim.count === 0) {
      const current = await tx.timeOffRequest.findUnique({ where: { id } });
      throw new AppError(
        409,
        'STATE_ERROR',
        current ? `Request is already ${current.status.toLowerCase()}` : 'Request not found'
      );
    }

    // In-app notification to employee
    if (tx.user?.findFirst && tx.notification?.create) {
      const empUser = await tx.user.findFirst({ where: { employeeId: request.employeeId } });
      if (empUser) {
        await tx.notification.create({
          data: {
            organizationId: request.employee?.organizationId || '00000000-0000-0000-0000-000000000001',
            userId: empUser.id,
            moduleId: 'timeoff',
            title: 'Leave Request Refused',
            message: `Your request for ${Number(request.days)} day(s) was refused. Reason: ${refusalReason || 'None provided'}`,
            type: 'ERROR',
            link: '/time-off',
          },
        });
      }
    }

    await writeAudit(tx, {
      actorId: approverUser.id,
      action: 'TIMEOFF_REQUEST_REFUSED',
      entity: 'time_off_request',
      entityId: id,
      payload: { employee_id: request.employeeId, reason: refusalReason || null },
    });

    const refused = await tx.timeOffRequest.findUnique({
      where: { id },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        type: { select: { id: true, name: true, code: true } },
      },
    });
    return { request: formatRequest(refused), allocation: null };
  });
}

// Contract cancel route: supports cancelling TO_APPROVE or APPROVED leave requests
export async function cancelRequest(id, actorUser, cancelReason) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.timeOffRequest.findUnique({
      where: { id },
      include: {
        type: true,
        employee: { select: { id: true, firstName: true, lastName: true, organizationId: true } },
      },
    });
    if (!request || (actorUser.organizationId && request.employee?.organizationId !== actorUser.organizationId && actorUser.role !== 'SYSTEM_ADMIN')) {
      throw new AppError(404, 'NOT_FOUND', 'Time off request not found');
    }
    if (actorUser.role === 'EMPLOYEE' && request.employeeId !== actorUser.employee_id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own leave request');
    }

    if (request.status === 'CANCELLED' || request.status === 'REFUSED') {
      throw new AppError(409, 'STATE_ERROR', `Request is already ${request.status.toLowerCase()}`);
    }

    const wasApproved = request.status === 'APPROVED';

    await tx.timeOffRequest.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    if (wasApproved) {
      // 1. Revert taken days on allocation
      if (request.type?.requiresAllocation) {
        await tx.$executeRaw`
          UPDATE time_off_allocations
          SET taken_days = GREATEST(0, taken_days - ${request.days}::numeric),
              updated_at = now()
          WHERE employee_id = ${request.employeeId}::uuid
            AND type_id = ${request.typeId}::uuid
            AND status = 'APPROVED'
        `;
      }

      // 2. Ledger reversal entry
      if (tx.leaveLedger?.findFirst && tx.leaveLedger?.create) {
        const lastLedger = await tx.leaveLedger.findFirst({
          where: { employeeId: request.employeeId, typeId: request.typeId },
          orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        });
        const previousBal = lastLedger ? Number(lastLedger.balanceAfter) : 0;
        await tx.leaveLedger.create({
          data: {
            organizationId: request.employee?.organizationId,
            employeeId: request.employeeId,
            typeId: request.typeId,
            transactionDate: new Date(),
            transactionType: 'CANCELLATION_REVERSAL',
            amount: Number(request.days),
            balanceAfter: previousBal + Number(request.days),
            referenceId: request.id,
            notes: `Reversal of cancelled leave: ${cancelReason || 'Cancelled by user'}`,
          },
        });
      }

      // 3. Remove ON_LEAVE attendance records so attendance returns to normal schedule
      if (tx.attendance?.deleteMany) {
        await tx.attendance.deleteMany({
          where: {
            employeeId: request.employeeId,
            status: 'ON_LEAVE',
            attendanceDate: {
              gte: request.dateFrom,
              lte: request.dateTo,
            },
          },
        });
      }
    }

    await writeAudit(tx, {
      actorId: actorUser.id,
      action: 'TIMEOFF_REQUEST_CANCELLED',
      entity: 'time_off_request',
      entityId: id,
      payload: { employee_id: request.employeeId, was_approved: wasApproved },
    });

    const cancelled = await tx.timeOffRequest.findUnique({
      where: { id },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        type: { select: { id: true, name: true, code: true } },
      },
    });
    return { request: formatRequest(cancelled), allocation: null };
  });
}

// ─── MANAGER APPROVAL WORKFLOW ────────────────────────────────────────────────

export async function getPendingApprovalsForManager(user, organizationId) {
  const isHighRole = ['ORG_OWNER', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'SYSTEM_ADMIN'].includes(user.role);

  let where = { status: 'TO_APPROVE' };

  if (!isHighRole) {
    if (!user.employee_id) {
      return [];
    }
    // Only direct reports of this manager
    where.employee = {
      managerId: user.employee_id,
      ...(organizationId ? { organizationId } : {}),
    };
  } else if (organizationId) {
    where.employee = { organizationId };
  }

  const requests = await prisma.timeOffRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      type: true,
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          managerId: true,
          department: { select: { id: true, name: true, code: true } },
          job: { select: { id: true, name: true } },
        },
      },
    },
  });

  // Calculate current leave balance and detect team calendar conflicts for each request
  const results = [];
  for (const req of requests) {
    // Current available balance for this leave type
    const allocs = await prisma.timeOffAllocation.findMany({
      where: {
        employeeId: req.employeeId,
        typeId: req.typeId,
        status: 'APPROVED',
        validFrom: { lte: req.dateTo },
        validTo: { gte: req.dateFrom },
      },
    });
    const totalAlloc = allocs.reduce((sum, a) => sum + Number(a.allocatedDays), 0);
    const totalTaken = allocs.reduce((sum, a) => sum + Number(a.takenDays), 0);
    const availableBalance = totalAlloc - totalTaken;

    // Check team calendar conflicts: other approved leaves in same team/manager
    const managerId = req.employee.managerId;
    let conflicts = [];
    if (managerId) {
      const conflictingLeaves = await prisma.timeOffRequest.findMany({
        where: {
          employeeId: { not: req.employeeId },
          employee: { managerId },
          status: 'APPROVED',
          dateFrom: { lte: req.dateTo },
          dateTo: { gte: req.dateFrom },
        },
        include: {
          employee: { select: { id: true, firstName: true, lastName: true } },
          type: { select: { name: true } },
        },
      });

      conflicts = conflictingLeaves.map((c) => ({
        employeeName: `${c.employee.firstName} ${c.employee.lastName}`,
        type: c.type.name,
        dateFrom: c.dateFrom.toISOString().slice(0, 10),
        dateTo: c.dateTo.toISOString().slice(0, 10),
      }));
    }

    results.push({
      ...formatRequest(req),
      available_balance: availableBalance,
      conflicts,
    });
  }

  return results;
}

// ─── LEAVE BALANCE REPORT & EMPLOYEE LEAVE LEDGER ─────────────────────────────

export async function getLeaveBalanceReport({
  period_start,
  period_end,
  employee_id,
  department_id,
  type_id,
  status,
  organization_id,
} = {}) {
  const currentYear = new Date().getFullYear();
  const startDate = period_start ? new Date(`${period_start.slice(0, 10)}T00:00:00.000Z`) : new Date(Date.UTC(currentYear, 0, 1));
  const endDate = period_end ? new Date(`${period_end.slice(0, 10)}T23:59:59.999Z`) : new Date(Date.UTC(currentYear, 11, 31, 23, 59, 59, 999));

  // Employees filter
  const empWhere = {};
  if (employee_id) empWhere.id = employee_id;
  if (department_id) empWhere.departmentId = department_id;
  if (status) empWhere.status = status;
  else empWhere.status = { not: 'TERMINATED' };
  if (organization_id) {
    empWhere.organizationId = organization_id;
  }

  const employees = await prisma.employee.findMany({
    where: empWhere,
    orderBy: { employeeCode: 'asc' },
    include: {
      department: { select: { id: true, name: true, code: true } },
      job: { select: { id: true, name: true } },
    },
  });

  const typeWhere = { isActive: true };
  if (organization_id) typeWhere.organizationId = organization_id;
  if (type_id) typeWhere.id = type_id;
  const leaveTypes = await prisma.timeOffType.findMany({
    where: typeWhere,
    orderBy: { code: 'asc' },
  });

  const empIds = employees.map((e) => e.id);

  // Allocations in period
  const allocations = await prisma.timeOffAllocation.findMany({
    where: {
      employeeId: { in: empIds },
      status: 'APPROVED',
      validFrom: { lte: endDate },
      validTo: { gte: startDate },
    },
  });

  // Approved leave requests overlapping period
  const requests = await prisma.timeOffRequest.findMany({
    where: {
      employeeId: { in: empIds },
      status: 'APPROVED',
      dateFrom: { lte: endDate },
      dateTo: { gte: startDate },
    },
    include: { type: true },
  });

  // Ledger entries
  const ledgerEntries = await prisma.leaveLedger.findMany({
    where: {
      employeeId: { in: empIds },
      transactionDate: { lte: endDate },
    },
    orderBy: { transactionDate: 'asc' },
  });

  const rows = [];
  let summaryTotalOpening = 0;
  let summaryTotalAdded = 0;
  let summaryTotalUtilized = 0;
  let summaryTotalClosing = 0;
  let summaryTotalUnpaid = 0;

  for (const emp of employees) {
    for (const lt of leaveTypes) {
      const empTypeLedger = ledgerEntries.filter(
        (l) => l.employeeId === emp.id && l.typeId === lt.id
      );

      // Opening balance: transactions strictly before startDate, or designated OPENING_BALANCE
      const priorEntries = empTypeLedger.filter((l) => new Date(l.transactionDate) < startDate);
      const openingFromLedger = priorEntries.reduce((sum, l) => sum + Number(l.amount), 0);

      // Allocations fallback if no prior ledger
      const empAlloc = allocations.find((a) => a.employeeId === emp.id && a.typeId === lt.id);
      const allocatedDays = empAlloc ? Number(empAlloc.allocatedDays) : 0;
      const openingBalance = openingFromLedger > 0 ? openingFromLedger : (empAlloc ? allocatedDays : 0);

      // In-period ledger transactions
      const inPeriodLedger = empTypeLedger.filter(
        (l) => new Date(l.transactionDate) >= startDate && new Date(l.transactionDate) <= endDate
      );

      const addedDuringPeriod = inPeriodLedger
        .filter((l) => Number(l.amount) > 0 && ['ACCRUAL', 'MANUAL_CREDIT', 'ADJUSTMENT'].includes(l.transactionType))
        .reduce((sum, l) => sum + Number(l.amount), 0);

      // Utilized days
      const utilizedFromLedger = inPeriodLedger
        .filter((l) => Number(l.amount) < 0 && l.transactionType === 'UTILIZED')
        .reduce((sum, l) => sum + Math.abs(Number(l.amount)), 0);

      const empRequests = requests.filter((r) => r.employeeId === emp.id && r.typeId === lt.id);
      const utilizedFromRequests = empRequests.reduce((sum, r) => sum + Number(r.days), 0);
      const utilized = utilizedFromLedger > 0 ? utilizedFromLedger : (empAlloc ? Number(empAlloc.takenDays) : utilizedFromRequests);

      // Closing balance
      const closingBalance = Math.max(0, openingBalance + addedDuringPeriod - utilized);

      // Unpaid leave taken
      const isUnpaidType = lt.code === 'LWP' || !lt.requiresAllocation;
      const unpaidLeaveUtilized = isUnpaidType ? utilized : 0;

      if (isUnpaidType) {
        summaryTotalUnpaid += unpaidLeaveUtilized;
      } else {
        summaryTotalOpening += openingBalance;
        summaryTotalAdded += addedDuringPeriod;
        summaryTotalUtilized += utilized;
        summaryTotalClosing += closingBalance;
      }

      rows.push({
        employee: {
          id: emp.id,
          employeeCode: emp.employeeCode,
          firstName: emp.firstName,
          lastName: emp.lastName,
          fullName: `${emp.firstName} ${emp.lastName}`.trim(),
          departmentName: emp.department?.name || '—',
          jobTitle: emp.job?.name || '—',
        },
        type: {
          id: lt.id,
          name: lt.name,
          code: lt.code,
          color: lt.color || '#3b82f6',
          unit: lt.unit,
          requiresAllocation: lt.requiresAllocation,
        },
        openingBalance,
        addedDuringPeriod,
        utilized,
        closingBalance,
        unpaidLeaveUtilized,
      });
    }
  }

  return {
    rows,
    summary: {
      totalOpening: summaryTotalOpening,
      totalAdded: summaryTotalAdded,
      totalUtilized: summaryTotalUtilized,
      totalClosing: summaryTotalClosing,
      totalUnpaidLeave: summaryTotalUnpaid,
    },
    meta: {
      periodStart: startDate.toISOString().slice(0, 10),
      periodEnd: endDate.toISOString().slice(0, 10),
      employeeCount: employees.length,
      rowCount: rows.length,
    },
  };
}

export async function getEmployeeLeaveLedger(employeeId, { type_id, start_date, end_date, organization_id } = {}) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      department: { select: { id: true, name: true } },
      job: { select: { id: true, name: true } },
      leavePolicy: true,
    },
  });
  if (!employee || (organization_id && employee.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const where = { employeeId };
  if (type_id) where.typeId = type_id;
  if (start_date || end_date) {
    where.transactionDate = {};
    if (start_date) where.transactionDate.gte = new Date(start_date);
    if (end_date) where.transactionDate.lte = new Date(end_date);
  }

  const entries = await prisma.leaveLedger.findMany({
    where,
    orderBy: [{ transactionDate: 'asc' }, { createdAt: 'asc' }],
    include: {
      type: { select: { id: true, name: true, code: true, color: true } },
    },
  });

  return {
    employee: {
      id: employee.id,
      employeeCode: employee.employeeCode,
      firstName: employee.firstName,
      lastName: employee.lastName,
      fullName: `${employee.firstName} ${employee.lastName}`.trim(),
      hireDate: employee.hireDate,
      departmentName: employee.department?.name || '—',
      jobTitle: employee.job?.name || '—',
      policyName: employee.leavePolicy?.name || 'Standard Policy',
    },
    entries: entries.map((e) => ({
      id: e.id,
      transactionDate: e.transactionDate.toISOString().slice(0, 10),
      transactionType: e.transactionType,
      amount: Number(e.amount),
      balanceAfter: Number(e.balanceAfter),
      referenceId: e.referenceId,
      notes: e.notes,
      type: e.type,
      createdAt: e.createdAt,
    })),
  };
}

export async function adjustLeaveBalance({
  employee_id,
  type_id,
  amount,
  notes,
  transaction_type = 'ADJUSTMENT',
  actorId,
  organization_id,
}) {
  const employee = await prisma.employee.findUnique({ where: { id: employee_id } });
  if (!employee || (organization_id && employee.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const type = await prisma.timeOffType.findUnique({ where: { id: type_id } });
  if (!type || (organization_id && type.organizationId && type.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Time off type not found');
  }

  return prisma.$transaction(async (tx) => {
    // Find latest ledger entry to compute balanceAfter
    const lastLedger = await tx.leaveLedger.findFirst({
      where: { employeeId: employee_id, typeId: type_id },
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
    });

    let currentBalance = 0;
    if (lastLedger) {
      currentBalance = Number(lastLedger.balanceAfter);
    } else {
      const activeAlloc = await tx.timeOffAllocation.findFirst({
        where: { employeeId: employee_id, typeId: type_id, status: 'APPROVED' },
      });
      if (activeAlloc) {
        currentBalance = Number(activeAlloc.allocatedDays) - Number(activeAlloc.takenDays);
      }
    }

    const newBalance = currentBalance + Number(amount);

    const ledger = await tx.leaveLedger.create({
      data: {
        organizationId: employee.organizationId || organization_id,
        employeeId: employee_id,
        typeId: type_id,
        transactionDate: new Date(),
        transactionType: transaction_type,
        amount: Number(amount),
        balanceAfter: newBalance,
        referenceId: `ADJ-${Date.now()}`,
        notes: notes || 'Manual balance adjustment by administrator',
      },
      include: {
        type: { select: { id: true, name: true, code: true } },
      },
    });

    // Update or create allocation
    const alloc = await tx.timeOffAllocation.findFirst({
      where: { employeeId: employee_id, typeId: type_id, status: 'APPROVED' },
    });
    if (alloc) {
      await tx.timeOffAllocation.update({
        where: { id: alloc.id },
        data: {
          allocatedDays: { increment: Number(amount) },
        },
      });
    }

    await writeAudit(tx, {
      actorId,
      action: 'LEAVE_BALANCE_ADJUSTED',
      entity: 'leave_ledger',
      entityId: ledger.id,
      payload: { employee_id, type_id, amount: Number(amount), new_balance: newBalance, notes },
    });

    return {
      id: ledger.id,
      transactionDate: ledger.transactionDate,
      transactionType: ledger.transactionType,
      amount: Number(ledger.amount),
      balanceAfter: Number(ledger.balanceAfter),
      notes: ledger.notes,
      type: ledger.type,
    };
  });
}

// ─── LEAVE ACCRUAL POLICIES & ACCRUAL SCHEDULER ──────────────────────────────

export async function listLeavePolicies({ organization_id } = {}) {
  const where = { isActive: true };
  if (organization_id) {
    where.OR = [{ organizationId: organization_id }, { organizationId: null }];
  }
  const policies = await prisma.leavePolicy.findMany({
    where,
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { employees: true } },
    },
  });

  return policies.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    is_default: p.isDefault,
    accrual_frequency: p.accrualFrequency,
    accrual_amount: Number(p.accrualAmount),
    annual_entitlement: p.annualEntitlement !== null ? Number(p.annualEntitlement) : null,
    accrual_timing: p.accrualTiming,
    waiting_period_months: p.waitingPeriodMonths,
    waiting_period_days: p.waitingPeriodDays,
    probation_eligible: p.probationEligible,
    prorated_first_period: p.proratedFirstPeriod,
    carry_forward_allowed: p.carryForwardAllowed,
    max_carry_forward: Number(p.maxCarryForward),
    carry_forward_expiry_months: p.carryForwardExpiryMonths,
    allow_negative_balance: p.allowNegativeBalance,
    max_balance: p.maxBalance !== null ? Number(p.maxBalance) : null,
    rounding_rule: p.roundingRule,
    is_active: p.isActive,
    employee_count: p._count.employees,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  }));
}

export async function getLeavePolicyById(id, organization_id = null) {
  const policy = await prisma.leavePolicy.findUnique({
    where: { id },
    include: {
      employees: {
        select: { id: true, employeeCode: true, firstName: true, lastName: true },
      },
    },
  });
  if (!policy || (organization_id && policy.organizationId && policy.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Leave policy not found');
  }
  return {
    ...policy,
    accrual_amount: Number(policy.accrualAmount),
    annual_entitlement: policy.annualEntitlement !== null ? Number(policy.annualEntitlement) : null,
    max_carry_forward: Number(policy.maxCarryForward),
    max_balance: policy.maxBalance !== null ? Number(policy.maxBalance) : null,
  };
}

export async function createLeavePolicy(data, actorId) {
  if (data.is_default) {
    await prisma.leavePolicy.updateMany({
      where: {
        isDefault: true,
        ...(data.organization_id ? { organizationId: data.organization_id } : {}),
      },
      data: { isDefault: false },
    });
  }

  const policy = await prisma.leavePolicy.create({
    data: {
      organizationId: data.organization_id || null,
      name: data.name,
      description: data.description || null,
      isDefault: data.is_default || false,
      accrualFrequency: data.accrual_frequency || 'MONTHLY',
      accrualAmount: data.accrual_amount ?? 1.5,
      annualEntitlement: data.annual_entitlement ?? 18.0,
      accrualTiming: data.accrual_timing || 'BEGINNING_OF_PERIOD',
      waitingPeriodMonths: data.waiting_period_months ?? 0,
      waitingPeriodDays: data.waiting_period_days ?? 0,
      probationEligible: data.probation_eligible || false,
      proratedFirstPeriod: data.prorated_first_period !== false,
      carryForwardAllowed: data.carry_forward_allowed !== false,
      maxCarryForward: data.max_carry_forward ?? 0,
      carryForwardExpiryMonths: data.carry_forward_expiry_months ?? 12,
      allowNegativeBalance: data.allow_negative_balance || false,
      maxBalance: data.max_balance ?? null,
      roundingRule: data.rounding_rule || 'NEAREST_HALF',
      isActive: true,
    },
  });

  await writeAudit(prisma, {
    actorId,
    action: 'LEAVE_POLICY_CREATED',
    entity: 'leave_policy',
    entityId: policy.id,
    payload: { name: policy.name, accrual_amount: Number(policy.accrualAmount) },
  });

  return getLeavePolicyById(policy.id);
}

export async function updateLeavePolicy(id, data, actorId, organization_id = null) {
  const existing = await prisma.leavePolicy.findUnique({ where: { id } });
  if (!existing || (organization_id && existing.organizationId && existing.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Leave policy not found');
  }

  if (data.is_default) {
    await prisma.leavePolicy.updateMany({
      where: {
        isDefault: true,
        id: { not: id },
        ...(existing.organizationId ? { organizationId: existing.organizationId } : {}),
      },
      data: { isDefault: false },
    });
  }

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.is_default !== undefined) updateData.isDefault = data.is_default;
  if (data.accrual_frequency !== undefined) updateData.accrualFrequency = data.accrual_frequency;
  if (data.accrual_amount !== undefined) updateData.accrualAmount = data.accrual_amount;
  if (data.annual_entitlement !== undefined) updateData.annualEntitlement = data.annual_entitlement;
  if (data.accrual_timing !== undefined) updateData.accrualTiming = data.accrual_timing;
  if (data.waiting_period_months !== undefined) updateData.waitingPeriodMonths = data.waiting_period_months;
  if (data.waiting_period_days !== undefined) updateData.waitingPeriodDays = data.waiting_period_days;
  if (data.probation_eligible !== undefined) updateData.probationEligible = data.probation_eligible;
  if (data.prorated_first_period !== undefined) updateData.proratedFirstPeriod = data.prorated_first_period;
  if (data.carry_forward_allowed !== undefined) updateData.carryForwardAllowed = data.carry_forward_allowed;
  if (data.max_carry_forward !== undefined) updateData.maxCarryForward = data.max_carry_forward;
  if (data.carry_forward_expiry_months !== undefined) updateData.carryForwardExpiryMonths = data.carry_forward_expiry_months;
  if (data.allow_negative_balance !== undefined) updateData.allowNegativeBalance = data.allow_negative_balance;
  if (data.max_balance !== undefined) updateData.maxBalance = data.max_balance;
  if (data.rounding_rule !== undefined) updateData.roundingRule = data.rounding_rule;

  const updated = await prisma.leavePolicy.update({
    where: { id },
    data: updateData,
  });

  await writeAudit(prisma, {
    actorId,
    action: 'LEAVE_POLICY_UPDATED',
    entity: 'leave_policy',
    entityId: id,
    payload: updateData,
  });

  return getLeavePolicyById(updated.id);
}

export async function deleteLeavePolicy(id, actorId, organization_id = null) {
  const policy = await prisma.leavePolicy.findUnique({ where: { id } });
  if (!policy || (organization_id && policy.organizationId && policy.organizationId !== organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Leave policy not found');
  }

  await prisma.leavePolicy.update({
    where: { id },
    data: { isActive: false },
  });

  await writeAudit(prisma, {
    actorId,
    action: 'LEAVE_POLICY_DEACTIVATED',
    entity: 'leave_policy',
    entityId: id,
    payload: { name: policy.name },
  });

  return { success: true };
}

// ─── ACCRUAL PREVIEW TOOL & RUNNER ────────────────────────────────────────────

export async function previewAccrualCalculation({
  employee_id,
  policy_id,
  start_date,
  end_date,
  sample_hire_date,
}) {
  let employee = null;
  let hireDate = sample_hire_date ? new Date(sample_hire_date) : new Date('2026-01-01');

  if (employee_id) {
    employee = await prisma.employee.findUnique({
      where: { id: employee_id },
      include: { leavePolicy: true },
    });
    if (employee) hireDate = new Date(employee.hireDate);
  }

  let policy = null;
  if (policy_id) {
    policy = await prisma.leavePolicy.findUnique({ where: { id: policy_id } });
  } else if (employee?.leavePolicy) {
    policy = employee.leavePolicy;
  } else {
    policy = await prisma.leavePolicy.findFirst({ where: { isDefault: true, isActive: true } });
  }

  if (!policy) {
    policy = {
      name: 'Default Policy',
      accrualFrequency: 'MONTHLY',
      accrualAmount: 1.5,
      waitingPeriodMonths: 3,
      waitingPeriodDays: 0,
      proratedFirstPeriod: true,
      maxBalance: 30,
    };
  }

  const rangeStart = start_date ? new Date(`${start_date.slice(0, 10)}T00:00:00.000Z`) : new Date(Date.UTC(2026, 0, 1));
  const rangeEnd = end_date ? new Date(`${end_date.slice(0, 10)}T23:59:59.999Z`) : new Date(Date.UTC(2026, 11, 31, 23, 59, 59, 999));

  // Compute waiting period completion date
  const waitingPeriodEnd = new Date(hireDate);
  waitingPeriodEnd.setMonth(waitingPeriodEnd.getMonth() + policy.waitingPeriodMonths);
  waitingPeriodEnd.setDate(waitingPeriodEnd.getDate() + policy.waitingPeriodDays);

  const timeline = [];
  let currentBalance = 0;

  // Month-by-month simulation
  const cur = new Date(Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth(), 1));
  const end = new Date(Date.UTC(rangeEnd.getUTCFullYear(), rangeEnd.getUTCMonth(), 1));

  while (cur <= end) {
    const y = cur.getUTCFullYear();
    const m = cur.getUTCMonth();
    const monthStr = `${y}-${String(m + 1).padStart(2, '0')}`;
    const monthStart = new Date(Date.UTC(y, m, 1));
    const monthEnd = new Date(Date.UTC(y, m + 1, 0));

    if (monthEnd < hireDate) {
      // Prior to joining
      timeline.push({
        period: monthStr,
        date: monthStart.toISOString().slice(0, 10),
        status: 'NOT_JOINED',
        accrual: 0,
        balance: 0,
        explanation: `Employee joins on ${hireDate.toISOString().slice(0, 10)}. No accrual prior to join date.`,
      });
    } else if (monthEnd < waitingPeriodEnd) {
      // In waiting period
      timeline.push({
        period: monthStr,
        date: monthStart.toISOString().slice(0, 10),
        status: 'WAITING_PERIOD',
        accrual: 0,
        balance: currentBalance,
        explanation: `Within ${policy.waitingPeriodMonths}-month service waiting period (completes on ${waitingPeriodEnd.toISOString().slice(0, 10)}).`,
      });
    } else {
      // Accrual eligible
      let accrued = Number(policy.accrualAmount);
      let isFirstEligibleMonth = monthStart <= waitingPeriodEnd && monthEnd >= waitingPeriodEnd;

      if (isFirstEligibleMonth && policy.proratedFirstPeriod) {
        // Prorate for remaining days in month
        const daysInMonth = monthEnd.getUTCDate();
        const eligibleDays = daysInMonth - waitingPeriodEnd.getUTCDate() + 1;
        const fraction = Math.max(0.2, Math.min(1.0, eligibleDays / daysInMonth));
        accrued = Number((Number(policy.accrualAmount) * fraction).toFixed(2));
      }

      currentBalance += accrued;
      if (policy.maxBalance && currentBalance > Number(policy.maxBalance)) {
        currentBalance = Number(policy.maxBalance);
      }

      timeline.push({
        period: monthStr,
        date: monthStart.toISOString().slice(0, 10),
        status: 'ACCRUED',
        accrual: accrued,
        balance: Number(currentBalance.toFixed(2)),
        explanation: isFirstEligibleMonth
          ? `First month of accrual after waiting period completion (prorated: ${accrued} days).`
          : `Regular monthly accrual of ${policy.accrualAmount} days credited.`,
      });
    }

    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }

  return {
    policy: {
      id: policy.id,
      name: policy.name,
      accrualAmount: Number(policy.accrualAmount),
      waitingPeriodMonths: policy.waitingPeriodMonths,
      maxBalance: policy.maxBalance ? Number(policy.maxBalance) : null,
    },
    employee: employee
      ? {
          id: employee.id,
          fullName: `${employee.firstName} ${employee.lastName}`,
          hireDate: employee.hireDate.toISOString().slice(0, 10),
        }
      : {
          fullName: 'Simulated Employee',
          hireDate: hireDate.toISOString().slice(0, 10),
        },
    waitingPeriodEndDate: waitingPeriodEnd.toISOString().slice(0, 10),
    timeline,
    finalEstimatedBalance: Number(currentBalance.toFixed(2)),
  };
}

export async function runLeaveAccrualScheduler({ target_month, organization_id, actorId }) {
  const now = new Date();
  const targetYear = target_month ? parseInt(target_month.split('-')[0], 10) : now.getFullYear();
  const targetMonthNum = target_month ? parseInt(target_month.split('-')[1], 10) - 1 : now.getMonth();
  const targetMonthStr = `${targetYear}-${String(targetMonthNum + 1).padStart(2, '0')}`;
  const targetMonthEnd = new Date(Date.UTC(targetYear, targetMonthNum + 1, 0, 23, 59, 59));

  // Find Privilege Leave or default leave type to accrue
  let leaveType = await prisma.timeOffType.findFirst({
    where: { code: 'PL', isActive: true, ...(organization_id ? { organizationId: organization_id } : {}) },
  });
  if (!leaveType) {
    leaveType = await prisma.timeOffType.findFirst({
      where: { requiresAllocation: true, isActive: true, ...(organization_id ? { organizationId: organization_id } : {}) },
    });
  }
  if (!leaveType) {
    throw new AppError(400, 'CONFIG_ERROR', 'No active allocatable leave type found for accrual');
  }

  // Active employees
  const empWhere = { status: 'ACTIVE' };
  if (organization_id) {
    empWhere.organizationId = organization_id;
  }
  const employees = await prisma.employee.findMany({
    where: empWhere,
    include: { leavePolicy: true },
  });

  const defaultPolicy = await prisma.leavePolicy.findFirst({
    where: { isDefault: true, isActive: true, ...(organization_id ? { organizationId: organization_id } : {}) },
  });

  const results = {
    processed: 0,
    accrued: 0,
    skippedWaitingPeriod: 0,
    skippedAlreadyCredited: 0,
    items: [],
  };

  const empIds = employees.map((e) => e.id);
  const refIds = empIds.map((id) => `ACCRUAL-${targetMonthStr}-${id}-${leaveType.code}`);

  const [existingLedgers, latestLedgers, approvedAllocs] = empIds.length
    ? await Promise.all([
        prisma.leaveLedger.findMany({
          where: { referenceId: { in: refIds } },
          select: { referenceId: true },
        }),
        prisma.leaveLedger.findMany({
          where: { employeeId: { in: empIds }, typeId: leaveType.id },
          orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
          select: { employeeId: true, balanceAfter: true },
        }),
        prisma.timeOffAllocation.findMany({
          where: { employeeId: { in: empIds }, typeId: leaveType.id, status: 'APPROVED' },
          select: { id: true, employeeId: true },
        }),
      ])
    : [[], [], []];

  const existingRefSet = new Set(existingLedgers.map((l) => l.referenceId));
  const latestBalByEmp = new Map();
  for (const l of latestLedgers) {
    if (!latestBalByEmp.has(l.employeeId)) {
      latestBalByEmp.set(l.employeeId, Number(l.balanceAfter));
    }
  }
  const allocIdByEmp = new Map();
  for (const a of approvedAllocs) {
    if (!allocIdByEmp.has(a.employeeId)) {
      allocIdByEmp.set(a.employeeId, a.id);
    }
  }

  const ledgerRowsToCreate = [];
  const allocIncrements = [];

  for (const emp of employees) {
    results.processed += 1;
    const policy = emp.leavePolicy || defaultPolicy;
    if (!policy) continue;

    // Waiting period check
    const waitingPeriodEnd = new Date(emp.hireDate);
    waitingPeriodEnd.setMonth(waitingPeriodEnd.getMonth() + policy.waitingPeriodMonths);

    if (targetMonthEnd < waitingPeriodEnd) {
      results.skippedWaitingPeriod += 1;
      results.items.push({
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        status: 'SKIPPED',
        reason: `In waiting period until ${waitingPeriodEnd.toISOString().slice(0, 10)}`,
      });
      continue;
    }

    // Idempotency check
    const refId = `ACCRUAL-${targetMonthStr}-${emp.id}-${leaveType.code}`;
    if (existingRefSet.has(refId)) {
      results.skippedAlreadyCredited += 1;
      results.items.push({
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        status: 'SKIPPED',
        reason: `Accrual already processed for ${targetMonthStr}`,
      });
      continue;
    }

    const accrualAmount = Number(policy.accrualAmount);
    const previousBal = latestBalByEmp.get(emp.id) ?? 0;
    const newBal = previousBal + accrualAmount;

    ledgerRowsToCreate.push({
      organizationId: emp.organizationId || organization_id,
      employeeId: emp.id,
      typeId: leaveType.id,
      transactionDate: targetMonthEnd,
      transactionType: 'ACCRUAL',
      amount: accrualAmount,
      balanceAfter: newBal,
      referenceId: refId,
      notes: `Monthly leave accrual for ${targetMonthStr} under policy: ${policy.name}`,
    });

    const allocId = allocIdByEmp.get(emp.id);
    if (allocId) {
      allocIncrements.push({ id: allocId, amount: accrualAmount });
    }

    results.accrued += 1;
    results.items.push({
      employeeCode: emp.employeeCode,
      employeeName: `${emp.firstName} ${emp.lastName}`,
      status: 'ACCRUED',
      amount: accrualAmount,
      newBalance: newBal,
    });
  }

  await prisma.$transaction(async (tx) => {
    if (ledgerRowsToCreate.length > 0) {
      await tx.leaveLedger.createMany({ data: ledgerRowsToCreate });
    }
    if (allocIncrements.length > 0) {
      await Promise.all(
        allocIncrements.map((item) =>
          tx.timeOffAllocation.update({
            where: { id: item.id },
            data: { allocatedDays: { increment: item.amount } },
          })
        )
      );
    }

    await writeAudit(tx, {
      actorId,
      action: 'LEAVE_ACCRUAL_BATCH_EXECUTED',
      entity: 'leave_ledger',
      payload: { target_month: targetMonthStr, accrued_count: results.accrued },
    });
  }, { maxWait: 15000, timeout: 60000 });

  return results;
}
