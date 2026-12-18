import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';

// Helper: Generate next sequential advance number: ADV-YYYY-0001
async function generateAdvanceNumber(orgId) {
  const year = new Date().getFullYear();
  const prefix = `ADV-${year}-`;
  const count = await prisma.employeeAdvance.count({
    where: { organizationId: orgId, advanceNumber: { startsWith: prefix } },
  });
  const seq = String(count + 1).padStart(4, '0');
  return `${prefix}${seq}`;
}

// ─── 1. List Advances with Filters & Permissions ──────────────────────────────
export async function listAdvances(orgId, options = {}) {
  const {
    status,
    employeeId,
    typeId,
    departmentId,
    startDate,
    endDate,
    search,
    user,
    view, // 'my', 'team', 'all'
  } = options;

  const where = { organizationId: orgId };

  const isHrOrAdmin = [
    'ADMIN',
    'ORG_OWNER',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_MANAGER',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
  ].includes(user?.role);

  // Authorization / Scope filter
  if (view === 'my' || (!isHrOrAdmin && view !== 'team')) {
    if (!user?.employee_id) {
      return { advances: [], summary: { totalIssued: 0, totalOutstanding: 0, totalRepaid: 0, activeCount: 0 } };
    }
    where.employeeId = user.employee_id;
  } else if (view === 'team') {
    if (!user?.employee_id) {
      return { advances: [], summary: { totalIssued: 0, totalOutstanding: 0, totalRepaid: 0, activeCount: 0 } };
    }
    const directReports = await prisma.employee.findMany({
      where: { organizationId: orgId, managerId: user.employee_id },
      select: { id: true },
    });
    where.employeeId = { in: directReports.map((d) => d.id) };
  } else if (!isHrOrAdmin) {
    where.employeeId = user?.employee_id || '__NONE__';
  } else if (employeeId) {
    where.employeeId = employeeId;
  }

  if (status && status !== 'ALL') {
    where.status = status;
  }
  if (typeId && typeId !== 'ALL') {
    where.typeId = typeId;
  }
  if (departmentId && departmentId !== 'ALL') {
    where.employee = { departmentId };
  }
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }
  if (search?.trim()) {
    where.OR = [
      { advanceNumber: { contains: search.trim(), mode: 'insensitive' } },
      { reason: { contains: search.trim(), mode: 'insensitive' } },
      { employee: { firstName: { contains: search.trim(), mode: 'insensitive' } } },
      { employee: { lastName: { contains: search.trim(), mode: 'insensitive' } } },
      { employee: { employeeCode: { contains: search.trim(), mode: 'insensitive' } } },
    ];
  }

  const advances = await prisma.employeeAdvance.findMany({
    where,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          department: { select: { id: true, name: true, code: true } },
          job: { select: { id: true, name: true } },
          manager: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      type: {
        select: { id: true, code: true, name: true },
      },
      schedules: {
        orderBy: { installmentNumber: 'asc' },
      },
      _count: { select: { audits: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Calculate summary statistics
  let totalIssued = 0;
  let totalOutstanding = 0;
  let totalRepaid = 0;
  let activeCount = 0;

  for (const a of advances) {
    const disbursed = Number(a.disbursedAmount || 0);
    const outstanding = Number(a.outstandingAmount || 0);
    const repaid = Number(a.repaidAmount || 0);

    totalIssued += disbursed;
    totalOutstanding += outstanding;
    totalRepaid += repaid;

    if (['DISBURSED', 'PARTIALLY_REPAID'].includes(a.status)) {
      activeCount++;
    }
  }

  return {
    advances,
    summary: {
      totalIssued: Number(totalIssued.toFixed(2)),
      totalOutstanding: Number(totalOutstanding.toFixed(2)),
      totalRepaid: Number(totalRepaid.toFixed(2)),
      activeCount,
      totalCount: advances.length,
    },
  };
}

// ─── 2. Get Advance Details ───────────────────────────────────────────────────
export async function getAdvanceById(orgId, advanceId, user) {
  const advance = await prisma.employeeAdvance.findUnique({
    where: { id: advanceId },
    include: {
      employee: {
        include: {
          department: true,
          job: true,
          manager: true,
        },
      },
      type: true,
      schedules: {
        orderBy: { installmentNumber: 'asc' },
      },
      audits: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!advance || advance.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance request not found.');
  }

  const isHrOrAdmin = [
    'ADMIN',
    'ORG_OWNER',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_MANAGER',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
  ].includes(user?.role);

  const isOwner = user?.employee_id === advance.employeeId;
  const isManager = user?.employee_id === advance.employee.managerId;

  if (!isHrOrAdmin && !isOwner && !isManager) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this advance record.');
  }

  return advance;
}

// ─── 3. Request New Advance ───────────────────────────────────────────────────
export async function createAdvance(orgId, data, user) {
  const {
    employeeId = user?.employee_id,
    typeId,
    requestedAmount,
    installmentCount = 1,
    repaymentMethod = 'SALARY_DEDUCTION',
    repaymentStartDate,
    reason,
  } = data;

  const targetEmpId = employeeId || user?.employee_id;
  if (!targetEmpId) {
    throw new AppError(400, 'EMPLOYEE_REQUIRED', 'Employee ID is required.');
  }

  const employee = await prisma.employee.findUnique({
    where: { id: targetEmpId },
    include: { manager: true, department: true },
  });
  if (!employee || employee.organizationId !== orgId) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found in organization.');
  }

  const type = await prisma.advanceType.findUnique({ where: { id: typeId } });
  if (!type || type.organizationId !== orgId || !type.isActive) {
    throw new AppError(400, 'INVALID_TYPE', 'Selected advance type is invalid or inactive.');
  }

  const parsedAmount = Number(requestedAmount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    throw new AppError(400, 'INVALID_AMOUNT', 'Requested amount must be a positive number.');
  }

  // Type Max Limit Check
  if (type.maxAmount && parsedAmount > Number(type.maxAmount)) {
    throw new AppError(
      400,
      'TYPE_LIMIT_EXCEEDED',
      `Requested amount ₹${parsedAmount} exceeds maximum limit of ₹${type.maxAmount} for ${type.name}.`
    );
  }

  const parsedInstallments = Number(installmentCount) || 1;
  if (type.maxInstallments && parsedInstallments > type.maxInstallments) {
    throw new AppError(
      400,
      'INSTALLMENT_LIMIT_EXCEEDED',
      `Installment count cannot exceed ${type.maxInstallments} months.`
    );
  }

  // Policy Checks
  const policy = await prisma.advancePolicy.findFirst({
    where: { organizationId: orgId, isActive: true },
  });
  if (policy) {
    if (policy.maxAdvanceAmount && parsedAmount > Number(policy.maxAdvanceAmount)) {
      throw new AppError(
        400,
        'POLICY_LIMIT_EXCEEDED',
        `Amount exceeds organizational policy limit of ₹${policy.maxAdvanceAmount}.`
      );
    }
  }

  const advanceNumber = await generateAdvanceNumber(orgId);
  const initialStatus = employee.managerId && policy?.requireManagerApproval ? 'PENDING_MANAGER' : (policy?.requireFinanceApproval ? 'PENDING_FINANCE' : 'APPROVED');

  const advance = await prisma.employeeAdvance.create({
    data: {
      organizationId: orgId,
      advanceNumber,
      employeeId: targetEmpId,
      typeId,
      requestedAmount: parsedAmount,
      approvedAmount: parsedAmount,
      installmentCount: parsedInstallments,
      installmentAmount: Number((parsedAmount / parsedInstallments).toFixed(2)),
      repaymentMethod,
      repaymentStartDate: repaymentStartDate ? new Date(repaymentStartDate) : null,
      reason,
      status: initialStatus,
    },
  });

  // Log audit
  await prisma.advanceAudit.create({
    data: {
      advanceId: advance.id,
      userId: user?.id,
      action: 'REQUESTED',
      notes: `Advance request of ₹${parsedAmount} submitted. Status: ${initialStatus}.`,
    },
  });

  // Notify manager
  if (initialStatus === 'PENDING_MANAGER' && employee.managerId) {
    const mgrUser = await prisma.user.findFirst({
      where: { employeeId: employee.managerId, isActive: true },
    });
    if (mgrUser) {
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: mgrUser.id,
          moduleId: 'advances',
          title: `Advance Request: ${employee.firstName} ${employee.lastName}`,
          message: `${employee.firstName} requested an advance of ₹${parsedAmount} (${type.name}).`,
          type: 'APPROVAL_REQUEST',
          link: '/advances',
        },
      });
    }
  }

  return advance;
}

// ─── 4. Manager Approval / Rejection ──────────────────────────────────────────
export async function managerAction(orgId, advanceId, actionData, user) {
  const { action, reason, notes } = actionData;

  const advance = await prisma.employeeAdvance.findUnique({
    where: { id: advanceId },
    include: { employee: true, type: true },
  });
  if (!advance || advance.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance request not found.');
  }

  const isHrOrAdmin = ['ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER'].includes(user?.role);
  const isDirectManager = user?.employee_id && user.employee_id === advance.employee.managerId;

  if (!isHrOrAdmin && !isDirectManager) {
    throw new AppError(403, 'FORBIDDEN', 'Only reporting manager or HR/Admin can take manager action.');
  }

  if (user?.employee_id === advance.employeeId && !isHrOrAdmin) {
    throw new AppError(403, 'SELF_APPROVAL_FORBIDDEN', 'You cannot approve your own advance request.');
  }

  if (advance.status !== 'PENDING_MANAGER' && advance.status !== 'SUBMITTED') {
    throw new AppError(400, 'INVALID_STATUS', `Cannot take manager action on advance in status ${advance.status}.`);
  }

  const policy = await prisma.advancePolicy.findFirst({
    where: { organizationId: orgId, isActive: true },
  });

  if (action === 'REJECT') {
    if (!reason?.trim()) {
      throw new AppError(400, 'REASON_REQUIRED', 'Rejection reason is mandatory.');
    }

    const updated = await prisma.employeeAdvance.update({
      where: { id: advanceId },
      data: {
        status: 'REJECTED',
        rejectedById: user.id,
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });

    await prisma.advanceAudit.create({
      data: {
        advanceId,
        userId: user.id,
        action: 'MANAGER_REJECTED',
        notes: `Rejected by manager: ${reason.trim()}`,
      },
    });

    // Notify employee
    const empUser = await prisma.user.findFirst({
      where: { employeeId: advance.employeeId, isActive: true },
    });
    if (empUser) {
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: empUser.id,
          moduleId: 'advances',
          title: `Advance Request Rejected: ${advance.advanceNumber}`,
          message: `Your advance request was rejected: ${reason.trim()}`,
          type: 'REJECTED',
          link: '/advances',
        },
      });
    }

    return updated;
  }

  if (action === 'APPROVE') {
    const nextStatus = policy?.requireFinanceApproval ? 'PENDING_FINANCE' : 'APPROVED';

    const updated = await prisma.employeeAdvance.update({
      where: { id: advanceId },
      data: {
        status: nextStatus,
        managerId: user.employee_id || user.id,
        managerApprovedAt: new Date(),
        managerNotes: notes?.trim() || null,
      },
    });

    await prisma.advanceAudit.create({
      data: {
        advanceId,
        userId: user.id,
        action: 'MANAGER_APPROVED',
        notes: notes?.trim() || 'Approved by reporting manager.',
      },
    });

    if (nextStatus === 'PENDING_FINANCE') {
      const financeUsers = await prisma.user.findMany({
        where: {
          organizationId: orgId,
          role: { in: ['ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'ACCOUNTANT', 'SYSTEM_ADMIN'] },
          isActive: true,
        },
      });
      for (const fu of financeUsers) {
        await prisma.notification.create({
          data: {
            organizationId: orgId,
            userId: fu.id,
            moduleId: 'advances',
            title: `Advance Pending Finance Review: ${advance.advanceNumber}`,
            message: `${advance.employee.firstName} ${advance.employee.lastName} requested an advance of ₹${advance.requestedAmount} (${advance.type.name}).`,
            type: 'APPROVAL_REQUEST',
            link: '/advances',
          },
        });
      }
    }

    return updated;
  }

  throw new AppError(400, 'INVALID_ACTION', 'Action must be APPROVE or REJECT.');
}

// ─── 5. Finance / Admin Approval & Rejection ──────────────────────────────────
export async function financeAction(orgId, advanceId, actionData, user) {
  const { action, reason, notes, approvedAmount, installmentCount } = actionData;

  const advance = await prisma.employeeAdvance.findUnique({
    where: { id: advanceId },
    include: { employee: true, type: true },
  });
  if (!advance || advance.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance not found.');
  }

  const isFinanceOrAdmin = [
    'ADMIN',
    'ORG_OWNER',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
    'ACCOUNTANT',
    'HR_MANAGER',
  ].includes(user?.role);

  if (!isFinanceOrAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Finance/Admin role required.');
  }

  if (action === 'REJECT') {
    if (!reason?.trim()) {
      throw new AppError(400, 'REASON_REQUIRED', 'Rejection reason is mandatory.');
    }

    const updated = await prisma.employeeAdvance.update({
      where: { id: advanceId },
      data: {
        status: 'REJECTED',
        rejectedById: user.id,
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });

    await prisma.advanceAudit.create({
      data: {
        advanceId,
        userId: user.id,
        action: 'FINANCE_REJECTED',
        notes: `Rejected by finance: ${reason.trim()}`,
      },
    });

    return updated;
  }

  if (action === 'APPROVE') {
    const finalAmount = approvedAmount ? Number(approvedAmount) : Number(advance.requestedAmount);
    const finalInstallments = installmentCount ? Number(installmentCount) : advance.installmentCount;
    const finalInstAmount = Number((finalAmount / finalInstallments).toFixed(2));

    const updated = await prisma.employeeAdvance.update({
      where: { id: advanceId },
      data: {
        status: 'APPROVED',
        approvedAmount: finalAmount,
        installmentCount: finalInstallments,
        installmentAmount: finalInstAmount,
        financeId: user.id,
        financeApprovedAt: new Date(),
        financeNotes: notes?.trim() || null,
      },
    });

    await prisma.advanceAudit.create({
      data: {
        advanceId,
        userId: user.id,
        action: 'FINANCE_APPROVED',
        notes: `Approved for ₹${finalAmount} in ${finalInstallments} monthly installments of ₹${finalInstAmount}.`,
      },
    });

    return updated;
  }

  throw new AppError(400, 'INVALID_ACTION', 'Action must be APPROVE or REJECT.');
}

// ─── 6. Disburse Advance & Generate Repayment Schedules ───────────────────────
export async function disburseAdvance(orgId, advanceId, disburseData, user) {
  const {
    disbursedAmount,
    disbursementReference,
    repaymentStartDate,
    installmentCount,
    notes,
  } = disburseData;

  const advance = await prisma.employeeAdvance.findUnique({
    where: { id: advanceId },
    include: { employee: true, type: true },
  });
  if (!advance || advance.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance not found.');
  }

  const isFinanceOrAdmin = [
    'ADMIN',
    'ORG_OWNER',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
    'ACCOUNTANT',
    'HR_MANAGER',
  ].includes(user?.role);

  if (!isFinanceOrAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Finance/Admin role required.');
  }

  if (advance.status !== 'APPROVED') {
    throw new AppError(400, 'INVALID_STATUS', `Only approved advances can be disbursed. Current status: ${advance.status}.`);
  }

  const amount = disbursedAmount ? Number(disbursedAmount) : Number(advance.approvedAmount || advance.requestedAmount);
  const count = installmentCount ? Number(installmentCount) : advance.installmentCount;
  const startDate = repaymentStartDate ? new Date(repaymentStartDate) : (advance.repaymentStartDate || new Date());
  startDate.setHours(0, 0, 0, 0);

  const installmentAmount = Math.floor((amount / count) * 100) / 100;
  const schedulesToCreate = [];

  let accumulated = 0;
  for (let i = 1; i <= count; i++) {
    const dueDate = new Date(startDate);
    dueDate.setMonth(dueDate.getMonth() + (i - 1));

    // Handle remainder on last installment
    let schedAmt = installmentAmount;
    if (i === count) {
      schedAmt = Number((amount - accumulated).toFixed(2));
    } else {
      accumulated += schedAmt;
    }

    schedulesToCreate.push({
      advanceId,
      installmentNumber: i,
      dueDate,
      scheduledAmount: schedAmt,
      repaidAmount: 0,
      status: 'PENDING',
      notes: `Installment #${i} of ${count}`,
    });
  }

  // Transaction: Update advance & create schedules
  const [updatedAdvance] = await prisma.$transaction([
    prisma.employeeAdvance.update({
      where: { id: advanceId },
      data: {
        status: 'DISBURSED',
        disbursedAmount: amount,
        outstandingAmount: amount,
        repaidAmount: 0,
        installmentCount: count,
        installmentAmount,
        repaymentStartDate: startDate,
        disbursedAt: new Date(),
        disbursedById: user.id,
        disbursementReference: disbursementReference?.trim() || `DISB-${Date.now()}`,
      },
    }),
    prisma.advanceRepaymentSchedule.createMany({
      data: schedulesToCreate,
    }),
    prisma.advanceAudit.create({
      data: {
        advanceId,
        userId: user.id,
        action: 'DISBURSED',
        notes: `Disbursed ₹${amount}. Ref: ${disbursementReference || '—'}. ${count} monthly installments scheduled. ${notes || ''}`,
      },
    }),
  ]);

  // Notify employee
  const empUser = await prisma.user.findFirst({
    where: { employeeId: advance.employeeId, isActive: true },
  });
  if (empUser) {
    await prisma.notification.create({
      data: {
        organizationId: orgId,
        userId: empUser.id,
        moduleId: 'advances',
        title: `Advance Disbursed: ₹${amount}`,
        message: `Your advance of ₹${amount} (${advance.type.name}) has been disbursed. Repayments start on ${startDate.toISOString().slice(0, 10)}.`,
        type: 'PAYMENT',
        link: '/advances',
      },
    });
  }

  return updatedAdvance;
}

// ─── 7. Manual Repayment / Settlement of Installment ──────────────────────────
export async function repayInstallment(orgId, advanceId, repayData, user) {
  const { installmentId, amount, notes } = repayData;

  const advance = await prisma.employeeAdvance.findUnique({
    where: { id: advanceId },
    include: { schedules: { orderBy: { installmentNumber: 'asc' } } },
  });
  if (!advance || advance.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance not found.');
  }

  const isFinanceOrAdmin = [
    'ADMIN',
    'ORG_OWNER',
    'ORG_ADMIN',
    'SYSTEM_ADMIN',
    'HR_PAYROLL_MANAGER',
    'HR_PAYROLL_USER',
    'ACCOUNTANT',
    'HR_MANAGER',
  ].includes(user?.role);

  if (!isFinanceOrAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Finance/Admin role required.');
  }

  let schedule = null;
  if (installmentId) {
    schedule = advance.schedules.find((s) => s.id === installmentId);
  } else {
    schedule = advance.schedules.find((s) => s.status === 'PENDING');
  }

  if (!schedule) {
    throw new AppError(400, 'NO_PENDING_SCHEDULE', 'No pending installments found to repay.');
  }

  const payAmt = amount ? Number(amount) : Number(schedule.scheduledAmount);

  // Update schedule
  await prisma.advanceRepaymentSchedule.update({
    where: { id: schedule.id },
    data: {
      status: 'PAID',
      repaidAmount: payAmt,
      notes: notes || 'Manual settlement recorded by finance',
    },
  });

  const newRepaid = Number(advance.repaidAmount) + payAmt;
  const newOutstanding = Math.max(0, Number(advance.outstandingAmount) - payAmt);
  const nextStatus = newOutstanding <= 0 ? 'FULLY_REPAID' : 'PARTIALLY_REPAID';

  const updatedAdvance = await prisma.employeeAdvance.update({
    where: { id: advanceId },
    data: {
      repaidAmount: newRepaid,
      outstandingAmount: newOutstanding,
      status: nextStatus,
    },
  });

  await prisma.advanceAudit.create({
    data: {
      advanceId,
      userId: user.id,
      action: 'REPAYMENT_RECORDED',
      notes: `Manual repayment of ₹${payAmt} for Installment #${schedule.installmentNumber}. Remaining outstanding: ₹${newOutstanding}.`,
    },
  });

  return updatedAdvance;
}

// ─── 8. Type & Policy CRUD ────────────────────────────────────────────────────
export async function getAdvanceTypes(orgId) {
  return prisma.advanceType.findMany({
    where: { organizationId: orgId },
    orderBy: { name: 'asc' },
  });
}

export async function createAdvanceType(orgId, data) {
  const { code, name, description, maxAmount, maxInstallments } = data;
  const normalizedCode = (code || name.replace(/[^a-zA-Z0-9]/g, '_')).toUpperCase();

  const existing = await prisma.advanceType.findFirst({
    where: { organizationId: orgId, code: normalizedCode },
  });
  if (existing) {
    throw new AppError(409, 'EXISTS', 'Advance type with this code already exists.');
  }

  return prisma.advanceType.create({
    data: {
      organizationId: orgId,
      code: normalizedCode,
      name,
      description,
      maxAmount: maxAmount ? Number(maxAmount) : null,
      maxInstallments: maxInstallments ? Number(maxInstallments) : 12,
      isActive: true,
    },
  });
}

export async function updateAdvanceType(orgId, id, data) {
  const existing = await prisma.advanceType.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Advance type not found.');
  }

  return prisma.advanceType.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description,
      maxAmount: data.maxAmount !== undefined ? (data.maxAmount ? Number(data.maxAmount) : null) : undefined,
      maxInstallments: data.maxInstallments !== undefined ? Number(data.maxInstallments) : undefined,
      isActive: data.isActive !== undefined ? !!data.isActive : undefined,
    },
  });
}

export async function getAdvancePolicy(orgId) {
  let policy = await prisma.advancePolicy.findFirst({
    where: { organizationId: orgId },
  });
  if (!policy) {
    policy = await prisma.advancePolicy.create({
      data: {
        organizationId: orgId,
        name: 'Standard Advance Policy',
        maxAdvanceAmount: 50000,
        maxInstallmentMonths: 12,
        requireManagerApproval: true,
        requireFinanceApproval: true,
        allowPayrollDeduction: true,
        currency: 'INR',
      },
    });
  }
  return policy;
}

export async function updateAdvancePolicy(orgId, data) {
  const existing = await getAdvancePolicy(orgId);
  return prisma.advancePolicy.update({
    where: { id: existing.id },
    data: {
      name: data.name,
      maxAdvanceAmount: data.maxAdvanceAmount ? Number(data.maxAdvanceAmount) : null,
      maxInstallmentMonths: data.maxInstallmentMonths ? Number(data.maxInstallmentMonths) : 12,
      requireManagerApproval: data.requireManagerApproval !== undefined ? !!data.requireManagerApproval : undefined,
      requireFinanceApproval: data.requireFinanceApproval !== undefined ? !!data.requireFinanceApproval : undefined,
      allowPayrollDeduction: data.allowPayrollDeduction !== undefined ? !!data.allowPayrollDeduction : undefined,
      currency: data.currency || 'INR',
      isActive: data.isActive !== undefined ? !!data.isActive : undefined,
    },
  });
}

// ─── 9. Reports & Recovery Tracking ───────────────────────────────────────────
export async function getAdvanceReports(orgId, options = {}) {
  const { startDate, endDate, departmentId } = options;
  const where = { organizationId: orgId };

  if (departmentId && departmentId !== 'ALL') {
    where.employee = { departmentId };
  }
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const advances = await prisma.employeeAdvance.findMany({
    where,
    include: {
      type: true,
      employee: { include: { department: true } },
      schedules: true,
    },
  });

  const typeMap = {};
  const deptMap = {};
  let totalDisbursed = 0;
  let totalOutstanding = 0;
  let totalRecovered = 0;

  for (const a of advances) {
    const disb = Number(a.disbursedAmount || 0);
    const out = Number(a.outstandingAmount || 0);
    const rep = Number(a.repaidAmount || 0);

    totalDisbursed += disb;
    totalOutstanding += out;
    totalRecovered += rep;

    const typeName = a.type.name;
    if (!typeMap[typeName]) typeMap[typeName] = { name: typeName, totalDisbursed: 0, totalOutstanding: 0, count: 0 };
    typeMap[typeName].totalDisbursed += disb;
    typeMap[typeName].totalOutstanding += out;
    typeMap[typeName].count += 1;

    const deptName = a.employee.department?.name || 'Unassigned';
    if (!deptMap[deptName]) deptMap[deptName] = { name: deptName, totalDisbursed: 0, totalOutstanding: 0, count: 0 };
    deptMap[deptName].totalDisbursed += disb;
    deptMap[deptName].totalOutstanding += out;
    deptMap[deptName].count += 1;
  }

  return {
    totalAdvances: advances.length,
    totalDisbursed: Number(totalDisbursed.toFixed(2)),
    totalOutstanding: Number(totalOutstanding.toFixed(2)),
    totalRecovered: Number(totalRecovered.toFixed(2)),
    byType: Object.values(typeMap),
    byDepartment: Object.values(deptMap),
    advances,
  };
}
