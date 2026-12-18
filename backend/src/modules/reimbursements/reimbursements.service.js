import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';

// Helper: Generate next sequential claim number: CLM-YYYY-0001
async function generateClaimNumber(orgId) {
  const year = new Date().getFullYear();
  const prefix = `CLM-${year}-`;
  const count = await prisma.reimbursementClaim.count({
    where: { organizationId: orgId, claimNumber: { startsWith: prefix } },
  });
  const seq = String(count + 1).padStart(4, '0');
  return `${prefix}${seq}`;
}

// ─── 1. List Claims with Filters & Permissions ────────────────────────────────
export async function listClaims(orgId, options = {}) {
  const {
    status,
    employeeId,
    categoryId,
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
      return { claims: [], summary: { totalClaimed: 0, totalPending: 0, totalApproved: 0, totalPaid: 0 } };
    }
    where.employeeId = user.employee_id;
  } else if (view === 'team') {
    // Show only direct reports of current user
    if (!user?.employee_id) {
      return { claims: [], summary: { totalClaimed: 0, totalPending: 0, totalApproved: 0, totalPaid: 0 } };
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
  if (categoryId && categoryId !== 'ALL') {
    where.categoryId = categoryId;
  }
  if (departmentId && departmentId !== 'ALL') {
    where.employee = { departmentId };
  }
  if (startDate || endDate) {
    where.expenseDate = {};
    if (startDate) where.expenseDate.gte = new Date(startDate);
    if (endDate) where.expenseDate.lte = new Date(endDate);
  }
  if (search?.trim()) {
    where.OR = [
      { claimNumber: { contains: search.trim(), mode: 'insensitive' } },
      { description: { contains: search.trim(), mode: 'insensitive' } },
      { employee: { firstName: { contains: search.trim(), mode: 'insensitive' } } },
      { employee: { lastName: { contains: search.trim(), mode: 'insensitive' } } },
      { employee: { employeeCode: { contains: search.trim(), mode: 'insensitive' } } },
    ];
  }

  const claims = await prisma.reimbursementClaim.findMany({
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
      category: {
        select: { id: true, code: true, name: true },
      },
      _count: { select: { audits: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Calculate summary statistics
  let totalClaimed = 0;
  let totalPending = 0;
  let totalApproved = 0;
  let totalPaid = 0;

  for (const c of claims) {
    const amt = Number(c.amount);
    totalClaimed += amt;
    if (['SUBMITTED', 'PENDING_MANAGER', 'PENDING_FINANCE'].includes(c.status)) {
      totalPending += amt;
    } else if (c.status === 'APPROVED' || c.status === 'PAYMENT_PROCESSING') {
      totalApproved += amt;
    } else if (c.status === 'PAID') {
      totalPaid += amt;
    }
  }

  return {
    claims,
    summary: {
      totalClaimed: Number(totalClaimed.toFixed(2)),
      totalPending: Number(totalPending.toFixed(2)),
      totalApproved: Number(totalApproved.toFixed(2)),
      totalPaid: Number(totalPaid.toFixed(2)),
      totalCount: claims.length,
    },
  };
}

// ─── 2. Get Claim Details with Audits & Receipts ──────────────────────────────
export async function getClaimById(orgId, claimId, user) {
  const claim = await prisma.reimbursementClaim.findUnique({
    where: { id: claimId },
    include: {
      employee: {
        include: {
          department: true,
          job: true,
          manager: true,
        },
      },
      category: true,
      audits: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!claim || claim.organizationId !== orgId) {
    throw new AppError(404, 'CLAIM_NOT_FOUND', 'Reimbursement claim not found.');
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

  const isOwner = user?.employee_id === claim.employeeId;
  const isManager = user?.employee_id === claim.employee.managerId;

  if (!isHrOrAdmin && !isOwner && !isManager) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this reimbursement claim.');
  }

  return claim;
}

// ─── 3. Submit New Claim ──────────────────────────────────────────────────────
export async function createClaim(orgId, data, user) {
  const {
    employeeId = user?.employee_id,
    categoryId,
    amount,
    expenseDate,
    description,
    project,
    client,
    paymentMethod,
    receiptUrl,
    receiptName,
    receiptSize,
  } = data;

  const targetEmpId = employeeId || user?.employee_id;
  if (!targetEmpId) {
    throw new AppError(400, 'EMPLOYEE_REQUIRED', 'Employee ID is required to submit a claim.');
  }

  const employee = await prisma.employee.findUnique({
    where: { id: targetEmpId },
    include: { manager: true, department: true },
  });
  if (!employee || employee.organizationId !== orgId) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found in organization.');
  }

  const category = await prisma.reimbursementCategory.findUnique({
    where: { id: categoryId },
  });
  if (!category || category.organizationId !== orgId || !category.isActive) {
    throw new AppError(400, 'INVALID_CATEGORY', 'Selected expense category is invalid or inactive.');
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    throw new AppError(400, 'INVALID_AMOUNT', 'Claim amount must be a positive number.');
  }

  // Category Limit Check
  if (category.maxLimit && parsedAmount > Number(category.maxLimit)) {
    throw new AppError(
      400,
      'CATEGORY_LIMIT_EXCEEDED',
      `Amount ₹${parsedAmount} exceeds maximum limit of ₹${category.maxLimit} for category "${category.name}".`
    );
  }

  // Receipt Mandatory Check
  if (category.receiptRequired || (category.receiptMinAmount && parsedAmount >= Number(category.receiptMinAmount))) {
    if (!receiptUrl && !receiptName) {
      throw new AppError(400, 'RECEIPT_REQUIRED', `A receipt or bill attachment is mandatory for category "${category.name}".`);
    }
  }

  // Organization Policy Check
  const policy = await prisma.reimbursementPolicy.findFirst({
    where: { organizationId: orgId, isActive: true },
  });
  if (policy) {
    if (policy.maxAmountPerClaim && parsedAmount > Number(policy.maxAmountPerClaim)) {
      if (policy.isStrictLimit) {
        throw new AppError(
          400,
          'POLICY_LIMIT_EXCEEDED',
          `Claim amount exceeds organizational maximum per-claim limit of ₹${policy.maxAmountPerClaim}.`
        );
      }
    }

    // Monthly Limit Check
    if (policy.monthlyLimitPerEmployee) {
      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      const monthlySum = await prisma.reimbursementClaim.aggregate({
        where: {
          employeeId: targetEmpId,
          status: { in: ['SUBMITTED', 'PENDING_MANAGER', 'PENDING_FINANCE', 'APPROVED', 'PAID'] },
          createdAt: { gte: startOfMonth },
        },
        _sum: { amount: true },
      });
      const currentMonthTotal = Number(monthlySum._sum.amount || 0);
      if (currentMonthTotal + parsedAmount > Number(policy.monthlyLimitPerEmployee)) {
        if (policy.isStrictLimit) {
          throw new AppError(
            400,
            'MONTHLY_LIMIT_EXCEEDED',
            `Claim would exceed your monthly reimbursement limit of ₹${policy.monthlyLimitPerEmployee} (Current total: ₹${currentMonthTotal}).`
          );
        }
      }
    }
  }

  const claimNumber = await generateClaimNumber(orgId);
  const initialStatus = employee.managerId && policy?.requireManagerApproval ? 'PENDING_MANAGER' : (policy?.requireFinanceApproval ? 'PENDING_FINANCE' : 'APPROVED');

  const claim = await prisma.reimbursementClaim.create({
    data: {
      organizationId: orgId,
      claimNumber,
      employeeId: targetEmpId,
      categoryId,
      amount: parsedAmount,
      expenseDate: new Date(expenseDate),
      description,
      project,
      client,
      paymentMethod,
      status: initialStatus,
      receiptUrl,
      receiptName,
      receiptSize: receiptSize ? Number(receiptSize) : null,
    },
  });

  // Log audit
  await prisma.reimbursementAudit.create({
    data: {
      claimId: claim.id,
      userId: user?.id,
      action: 'SUBMITTED',
      newStatus: initialStatus,
      notes: `Claim submitted for ₹${parsedAmount}. Status: ${initialStatus}.`,
    },
  });

  // Notify manager if routed to manager
  if (initialStatus === 'PENDING_MANAGER' && employee.managerId) {
    const mgrUser = await prisma.user.findFirst({
      where: { employeeId: employee.managerId, isActive: true },
    });
    if (mgrUser) {
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: mgrUser.id,
          moduleId: 'reimbursements',
          title: `Reimbursement Claim: ${employee.firstName} ${employee.lastName}`,
          message: `${employee.firstName} submitted an expense claim of ₹${parsedAmount} for ${category.name}.`,
          type: 'APPROVAL_REQUEST',
          link: '/reimbursements',
        },
      });
    }
  }

  return claim;
}

// ─── 4. Reporting Manager Action (Approve / Reject) ───────────────────────────
export async function managerAction(orgId, claimId, actionData, user) {
  const { action, reason, notes } = actionData;

  const claim = await prisma.reimbursementClaim.findUnique({
    where: { id: claimId },
    include: { employee: true, category: true },
  });
  if (!claim || claim.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Claim not found.');
  }

  const isHrOrAdmin = ['ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER'].includes(user?.role);
  const isDirectManager = user?.employee_id && user.employee_id === claim.employee.managerId;

  if (!isHrOrAdmin && !isDirectManager) {
    throw new AppError(403, 'FORBIDDEN', 'Only the assigned reporting manager or HR/Admin can review this claim.');
  }

  // Prevent self-approval
  if (user?.employee_id === claim.employeeId && !isHrOrAdmin) {
    throw new AppError(403, 'SELF_APPROVAL_FORBIDDEN', 'You cannot approve your own reimbursement claim.');
  }

  if (claim.status !== 'PENDING_MANAGER' && claim.status !== 'SUBMITTED') {
    throw new AppError(400, 'INVALID_STATUS', `Cannot take manager action on a claim with status ${claim.status}.`);
  }

  const policy = await prisma.reimbursementPolicy.findFirst({
    where: { organizationId: orgId, isActive: true },
  });

  if (action === 'REJECT') {
    if (!reason?.trim()) {
      throw new AppError(400, 'REASON_REQUIRED', 'A rejection reason is mandatory.');
    }

    const updated = await prisma.reimbursementClaim.update({
      where: { id: claimId },
      data: {
        status: 'REJECTED',
        rejectedById: user.id,
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });

    await prisma.reimbursementAudit.create({
      data: {
        claimId,
        userId: user.id,
        action: 'MANAGER_REJECTED',
        previousStatus: claim.status,
        newStatus: 'REJECTED',
        notes: `Rejected by manager: ${reason.trim()}`,
      },
    });

    // Notify employee
    const empUser = await prisma.user.findFirst({
      where: { employeeId: claim.employeeId, isActive: true },
    });
    if (empUser) {
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: empUser.id,
          moduleId: 'reimbursements',
          title: `Reimbursement Claim Rejected: ${claim.claimNumber}`,
          message: `Your claim for ₹${claim.amount} was rejected: ${reason.trim()}`,
          type: 'REJECTED',
          link: '/reimbursements',
        },
      });
    }

    return updated;
  }

  if (action === 'APPROVE') {
    const nextStatus = policy?.requireFinanceApproval ? 'PENDING_FINANCE' : 'APPROVED';

    const updated = await prisma.reimbursementClaim.update({
      where: { id: claimId },
      data: {
        status: nextStatus,
        managerId: user.employee_id || user.id,
        managerApprovedAt: new Date(),
        managerNotes: notes?.trim() || null,
      },
    });

    await prisma.reimbursementAudit.create({
      data: {
        claimId,
        userId: user.id,
        action: 'MANAGER_APPROVED',
        previousStatus: claim.status,
        newStatus: nextStatus,
        notes: notes?.trim() || 'Approved by reporting manager.',
      },
    });

    // If next status is PENDING_FINANCE, notify finance team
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
            moduleId: 'reimbursements',
            title: `Claim Pending Finance Review: ${claim.claimNumber}`,
            message: `${claim.employee.firstName} ${claim.employee.lastName}'s claim for ₹${claim.amount} (${claim.category.name}) requires finance verification.`,
            type: 'APPROVAL_REQUEST',
            link: '/reimbursements',
          },
        });
      }
    } else {
      // Direct approval -> notify employee
      const empUser = await prisma.user.findFirst({
        where: { employeeId: claim.employeeId, isActive: true },
      });
      if (empUser) {
        await prisma.notification.create({
          data: {
            organizationId: orgId,
            userId: empUser.id,
            moduleId: 'reimbursements',
            title: `Reimbursement Claim Approved: ${claim.claimNumber}`,
            message: `Your claim for ₹${claim.amount} has been approved.`,
            type: 'APPROVED',
            link: '/reimbursements',
          },
        });
      }
    }

    return updated;
  }

  throw new AppError(400, 'INVALID_ACTION', 'Action must be APPROVE or REJECT.');
}

// ─── 5. Finance / Admin Action (Approve / Reject / Mark Paid) ─────────────────
export async function financeAction(orgId, claimId, actionData, user) {
  const { action, reason, notes, paymentReference, paymentMethod, paymentNotes } = actionData;

  const claim = await prisma.reimbursementClaim.findUnique({
    where: { id: claimId },
    include: { employee: true, category: true },
  });
  if (!claim || claim.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Claim not found.');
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
      throw new AppError(400, 'REASON_REQUIRED', 'A rejection reason is mandatory.');
    }

    const updated = await prisma.reimbursementClaim.update({
      where: { id: claimId },
      data: {
        status: 'REJECTED',
        rejectedById: user.id,
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });

    await prisma.reimbursementAudit.create({
      data: {
        claimId,
        userId: user.id,
        action: 'FINANCE_REJECTED',
        previousStatus: claim.status,
        newStatus: 'REJECTED',
        notes: `Rejected by finance: ${reason.trim()}`,
      },
    });

    return updated;
  }

  if (action === 'APPROVE') {
    const updated = await prisma.reimbursementClaim.update({
      where: { id: claimId },
      data: {
        status: 'APPROVED',
        financeId: user.id,
        financeApprovedAt: new Date(),
        financeNotes: notes?.trim() || null,
      },
    });

    await prisma.reimbursementAudit.create({
      data: {
        claimId,
        userId: user.id,
        action: 'FINANCE_APPROVED',
        previousStatus: claim.status,
        newStatus: 'APPROVED',
        notes: notes?.trim() || 'Verified and approved by finance.',
      },
    });

    return updated;
  }

  if (action === 'MARK_PAID') {
    if (!paymentReference?.trim()) {
      throw new AppError(400, 'PAYMENT_REF_REQUIRED', 'Payment reference or transaction ID is required.');
    }

    const updated = await prisma.reimbursementClaim.update({
      where: { id: claimId },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        paymentReference: paymentReference.trim(),
        paymentMethod: paymentMethod || claim.paymentMethod || 'BANK_TRANSFER',
        paymentNotes: paymentNotes?.trim() || null,
      },
    });

    await prisma.reimbursementAudit.create({
      data: {
        claimId,
        userId: user.id,
        action: 'PAYMENT_SETTLED',
        previousStatus: claim.status,
        newStatus: 'PAID',
        notes: `Payment recorded via ${paymentMethod || 'Bank Transfer'}. Ref: ${paymentReference.trim()}`,
      },
    });

    // Notify employee of payment disbursement
    const empUser = await prisma.user.findFirst({
      where: { employeeId: claim.employeeId, isActive: true },
    });
    if (empUser) {
      await prisma.notification.create({
        data: {
          organizationId: orgId,
          userId: empUser.id,
          moduleId: 'reimbursements',
          title: `Reimbursement Disbursed: ₹${claim.amount}`,
          message: `Your claim ${claim.claimNumber} has been paid. Transaction Reference: ${paymentReference.trim()}`,
          type: 'PAYMENT',
          link: '/reimbursements',
        },
      });
    }

    return updated;
  }

  throw new AppError(400, 'INVALID_ACTION', 'Action must be APPROVE, REJECT, or MARK_PAID.');
}

// ─── 6. Category & Policy CRUD ───────────────────────────────────────────────
export async function getCategories(orgId) {
  return prisma.reimbursementCategory.findMany({
    where: { organizationId: orgId },
    orderBy: { name: 'asc' },
  });
}

export async function createCategory(orgId, data) {
  const { code, name, description, maxLimit, receiptRequired, receiptMinAmount } = data;
  const normalizedCode = (code || name.replace(/[^a-zA-Z0-9]/g, '_')).toUpperCase();

  const existing = await prisma.reimbursementCategory.findFirst({
    where: { organizationId: orgId, code: normalizedCode },
  });
  if (existing) {
    throw new AppError(409, 'EXISTS', 'Category with this code already exists.');
  }

  return prisma.reimbursementCategory.create({
    data: {
      organizationId: orgId,
      code: normalizedCode,
      name,
      description,
      maxLimit: maxLimit ? Number(maxLimit) : null,
      receiptRequired: !!receiptRequired,
      receiptMinAmount: receiptMinAmount ? Number(receiptMinAmount) : 0,
      isActive: true,
    },
  });
}

export async function updateCategory(orgId, id, data) {
  const existing = await prisma.reimbursementCategory.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Category not found.');
  }

  return prisma.reimbursementCategory.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description,
      maxLimit: data.maxLimit !== undefined ? (data.maxLimit ? Number(data.maxLimit) : null) : undefined,
      receiptRequired: data.receiptRequired !== undefined ? !!data.receiptRequired : undefined,
      receiptMinAmount: data.receiptMinAmount !== undefined ? Number(data.receiptMinAmount) : undefined,
      isActive: data.isActive !== undefined ? !!data.isActive : undefined,
    },
  });
}

export async function deleteCategory(orgId, id) {
  const existing = await prisma.reimbursementCategory.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== orgId) {
    throw new AppError(404, 'NOT_FOUND', 'Category not found.');
  }

  // Deactivate instead of hard delete to preserve referential integrity of historical claims
  return prisma.reimbursementCategory.update({
    where: { id },
    data: { isActive: false },
  });
}

export async function getPolicy(orgId) {
  let policy = await prisma.reimbursementPolicy.findFirst({
    where: { organizationId: orgId },
  });
  if (!policy) {
    policy = await prisma.reimbursementPolicy.create({
      data: {
        organizationId: orgId,
        name: 'Default Reimbursement Policy',
        maxAmountPerClaim: 50000,
        monthlyLimitPerEmployee: 100000,
        receiptThreshold: 500,
        requireManagerApproval: true,
        requireFinanceApproval: true,
        isStrictLimit: true,
        currency: 'INR',
      },
    });
  }
  return policy;
}

export async function updatePolicy(orgId, data) {
  const existing = await getPolicy(orgId);
  return prisma.reimbursementPolicy.update({
    where: { id: existing.id },
    data: {
      name: data.name,
      maxAmountPerClaim: data.maxAmountPerClaim ? Number(data.maxAmountPerClaim) : null,
      monthlyLimitPerEmployee: data.monthlyLimitPerEmployee ? Number(data.monthlyLimitPerEmployee) : null,
      yearlyLimitPerEmployee: data.yearlyLimitPerEmployee ? Number(data.yearlyLimitPerEmployee) : null,
      receiptThreshold: data.receiptThreshold ? Number(data.receiptThreshold) : 0,
      requireManagerApproval: data.requireManagerApproval !== undefined ? !!data.requireManagerApproval : undefined,
      requireFinanceApproval: data.requireFinanceApproval !== undefined ? !!data.requireFinanceApproval : undefined,
      isStrictLimit: data.isStrictLimit !== undefined ? !!data.isStrictLimit : undefined,
      currency: data.currency || 'INR',
      isActive: data.isActive !== undefined ? !!data.isActive : undefined,
    },
  });
}

// ─── 7. Reports & Summary Aggregates ──────────────────────────────────────────
export async function getReimbursementReports(orgId, options = {}) {
  const { startDate, endDate, departmentId } = options;
  const where = { organizationId: orgId };

  if (departmentId && departmentId !== 'ALL') {
    where.employee = { departmentId };
  }
  if (startDate || endDate) {
    where.expenseDate = {};
    if (startDate) where.expenseDate.gte = new Date(startDate);
    if (endDate) where.expenseDate.lte = new Date(endDate);
  }

  const claims = await prisma.reimbursementClaim.findMany({
    where,
    include: {
      category: true,
      employee: { include: { department: true } },
    },
  });

  // Category aggregates
  const categoryMap = {};
  // Department aggregates
  const deptMap = {};
  // Status aggregates
  const statusMap = { SUBMITTED: 0, PENDING_MANAGER: 0, PENDING_FINANCE: 0, APPROVED: 0, PAID: 0, REJECTED: 0 };

  let totalAmount = 0;
  for (const c of claims) {
    const amt = Number(c.amount);
    totalAmount += amt;

    const catName = c.category.name;
    if (!categoryMap[catName]) categoryMap[catName] = { name: catName, code: c.category.code, total: 0, count: 0 };
    categoryMap[catName].total += amt;
    categoryMap[catName].count += 1;

    const deptName = c.employee.department?.name || 'Unassigned';
    if (!deptMap[deptName]) deptMap[deptName] = { name: deptName, total: 0, count: 0 };
    deptMap[deptName].total += amt;
    deptMap[deptName].count += 1;

    if (statusMap[c.status] !== undefined) statusMap[c.status] += amt;
  }

  return {
    totalClaims: claims.length,
    totalAmount: Number(totalAmount.toFixed(2)),
    byCategory: Object.values(categoryMap),
    byDepartment: Object.values(deptMap),
    byStatus: statusMap,
    claims,
  };
}
