import { AppError } from '../../shared/errors.js';
import { prisma } from '../../shared/prisma.js';
import { writeAudit } from '../../shared/audit.js';
import { invalidateCachePattern } from '../../shared/redis.js';
import { computePayrun, getEligibility } from './orchestrator.js';

// The whole payrun lifecycle lives in this table.
// COMPUTE is special (it orchestrates payslips) and handled by the orchestrator.
const TRANSITIONS = {
  COMPUTE: { from: ['DRAFT', 'COMPUTED'], to: 'COMPUTED' },
  VALIDATE: { from: ['COMPUTED'], to: 'VALIDATED', timestamp: 'validatedAt' },
  MARK_PAID: { from: ['VALIDATED'], to: 'PAID', timestamp: 'paidAt' },
  CANCEL: { from: ['DRAFT', 'COMPUTED', 'VALIDATED'], to: 'CANCELLED' },
};

// DB payrun row -> API shape (Decimals become numbers).
function toPublicPayrun(payrun) {
  return {
    id: payrun.id,
    name: payrun.name,
    status: payrun.status,
    period_start: payrun.periodStart,
    period_end: payrun.periodEnd,
    structure_id: payrun.structureId,
    total_gross: payrun.totalGross == null ? null : Number(payrun.totalGross),
    total_deductions: payrun.totalDeductions == null ? null : Number(payrun.totalDeductions),
    total_net: payrun.totalNet == null ? null : Number(payrun.totalNet),
    employees_count: payrun._count ? payrun._count.employees : undefined,
    created_at: payrun.createdAt,
    computed_at: payrun.computedAt,
    validated_at: payrun.validatedAt,
    paid_at: payrun.paidAt,
  };
}

export async function listPayruns(organizationId = null) {
  const payruns = await prisma.payrun.findMany({
    where: organizationId ? { organizationId } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      structure: { select: { id: true, code: true, name: true } },
      _count: { select: { employees: true, payslips: true, warnings: true } },
    },
  });
  return payruns.map((payrun) => ({
    ...toPublicPayrun(payrun),
    structure: payrun.structure || null,
    payslips_count: payrun._count?.payslips ?? 0,
    warnings_count: payrun._count?.warnings ?? 0,
  }));
}

export async function getPayrun(payrunId, organizationId = null) {
  const payrun = await prisma.payrun.findFirst({
    where: { id: payrunId, ...(organizationId ? { organizationId } : {}) },
    include: {
      _count: { select: { employees: true, payslips: true, warnings: true } },
      structure: {
        select: {
          id: true,
          code: true,
          name: true,
          rules: {
            where: { isActive: true },
            orderBy: [{ sequence: 'asc' }, { code: 'asc' }],
            select: {
              id: true,
              name: true,
              code: true,
              category: true,
              sequence: true,
              computationType: true,
              fixedAmount: true,
              percentage: true,
              baseCode: true,
              formula: true,
            },
          },
        },
      },
      warnings: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          payslipId: true,
          code: true,
          severity: true,
          message: true,
          resolved: true,
          createdAt: true,
        },
      },
    },
  });
  if (!payrun) {
    throw new AppError(404, 'NOT_FOUND', 'Payrun not found');
  }
  return {
    ...toPublicPayrun(payrun),
    structure: payrun.structure
      ? {
          id: payrun.structure.id,
          code: payrun.structure.code,
          name: payrun.structure.name,
          rules: (payrun.structure.rules || []).map((r) => ({
            id: r.id,
            name: r.name,
            code: r.code,
            category: r.category,
            sequence: r.sequence,
            computation_type: r.computationType,
            fixed_amount: r.fixedAmount == null ? null : Number(r.fixedAmount),
            percentage: r.percentage == null ? null : Number(r.percentage),
            base_code: r.baseCode,
            formula: r.formula,
          })),
        }
      : null,
    payslips_count: payrun._count?.payslips ?? 0,
    warnings_count: payrun._count?.warnings ?? 0,
    warnings: payrun.warnings.map((w) => ({
      id: w.id,
      payslip_id: w.payslipId,
      code: w.code,
      severity: w.severity,
      message: w.message,
      resolved: w.resolved,
      created_at: w.createdAt,
    })),
  };
}

// Wizard finalize: validate inputs, then create DRAFT payrun + selections atomically.
export async function createPayrun(data, actorId) {
  if (new Date(data.period_end) < new Date(data.period_start)) {
    throw new AppError(422, 'UNPROCESSABLE', 'period_end must be on or after period_start');
  }
  if (new Set(data.employee_ids).size !== data.employee_ids.length) {
    throw new AppError(422, 'UNPROCESSABLE', 'employee_ids must not contain duplicates');
  }

  const orgId = data.organization_id || null;
  const [structure, employees] = await Promise.all([
    prisma.salaryStructure.findFirst({
      where: { id: data.structure_id, ...(orgId ? { organizationId: orgId } : {}) },
    }),
    prisma.employee.findMany({
      where: { id: { in: data.employee_ids }, ...(orgId ? { organizationId: orgId } : {}) },
    }),
  ]);
  if (!structure) {
    throw new AppError(404, 'NOT_FOUND', 'Salary structure not found');
  }
  if (employees.length !== data.employee_ids.length) {
    throw new AppError(422, 'UNPROCESSABLE', 'One or more employees do not exist');
  }
  const inactive = employees.filter((employee) => employee.status !== 'ACTIVE');
  if (inactive.length > 0) {
    throw new AppError(
      422,
      'UNPROCESSABLE',
      `Employees must be ACTIVE: ${inactive.map((e) => e.employeeCode).join(', ')}`
    );
  }

  return prisma.$transaction(async (tx) => {
    const resolvedOrgId =
      data.organization_id || employees[0]?.organizationId || structure.organizationId || null;
    const payrun = await tx.payrun.create({
      data: {
        organizationId: resolvedOrgId,
        name: data.name,
        structureId: data.structure_id,
        periodStart: new Date(data.period_start),
        periodEnd: new Date(data.period_end),
        createdBy: actorId,
        status: 'DRAFT',
        employees: {
          create: data.employee_ids.map((employeeId) => ({ employeeId })),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'PAYRUN_CREATED',
        entity: 'payrun',
        entityId: payrun.id,
        payload: { name: payrun.name, employees: data.employee_ids.length },
      },
    });
    return {
      ...toPublicPayrun(payrun),
      structure: { id: structure.id, code: structure.code, name: structure.name },
      employees_count: data.employee_ids.length,
    };
  }, { maxWait: 10000, timeout: 30000 });
}

// COMPUTE / VALIDATE / MARK_PAID / CANCEL — one endpoint, table-driven.
export async function statusChange(payrunId, action, actorId, organizationId = null) {
  const transition = TRANSITIONS[action];
  if (!transition) {
    throw new AppError(422, 'UNPROCESSABLE', `Unknown action '${action}'`);
  }

  if (organizationId) {
    const owned = await prisma.payrun.findFirst({
      where: { id: payrunId, organizationId },
      select: { id: true },
    });
    if (!owned) {
      throw new AppError(404, 'NOT_FOUND', 'Payrun not found');
    }
  }

  // COMPUTE orchestrates payslip generation inside the orchestrator's transaction.
  if (action === 'COMPUTE') {
    const computed = await computePayrun(payrunId, actorId);
    await invalidateCachePattern('payslip:detail:*');
    return computed;
  }

  // VALIDATE checks for any unresolved ERROR-severity warnings before allowing transition.
  if (action === 'VALIDATE') {
    const blockingWarnings = await prisma.payrollWarning.findMany({
      where: {
        payrunId,
        severity: 'ERROR',
        resolved: false,
      },
      select: {
        id: true,
        code: true,
        severity: true,
        message: true,
        payslipId: true,
      },
    });

    if (blockingWarnings.length > 0) {
      throw new AppError(
        422,
        'UNPROCESSABLE',
        'Cannot validate payrun with unresolved ERROR warnings',
        blockingWarnings
      );
    }
  }

  // The other actions are a single conditional status update:
  // `updateMany WHERE status IN (...)` is atomic, so two concurrent calls
  // cannot both pass - the loser sees count 0 and gets 409.
  return prisma.$transaction(async (tx) => {
    const result = await tx.payrun.updateMany({
      where: { id: payrunId, status: { in: transition.from } },
      data: {
        status: transition.to,
        ...(transition.timestamp ? { [transition.timestamp]: new Date() } : {}),
      },
    });
    if (result.count === 0) {
      const payrun = await tx.payrun.findUnique({ where: { id: payrunId } });
      if (!payrun) {
        throw new AppError(404, 'NOT_FOUND', 'Payrun not found');
      }
      throw new AppError(409, 'STATE_ERROR', `Cannot ${action} a ${payrun.status} payrun`);
    }

    // Cascade the status transition to the payrun's payslips so that
    // payslip-level KPIs (e.g. dashboard total_net_paid, which sums
    // PAID payslips) stay consistent with the payrun state.
    if (action === 'VALIDATE' || action === 'MARK_PAID') {
      await tx.payslip.updateMany({
        where: { payrunId },
        data: { status: transition.to },
      });
    }

    // Reconcile and deduct advance installments if marked PAID
    if (action === 'MARK_PAID') {
      const advLines = await tx.payslipLine.findMany({
        where: {
          code: 'ADV_DED',
          payslip: { payrunId },
        },
        include: { payslip: true },
      });

      for (const line of advLines) {
        const empId = line.payslip.employeeId;
        const pendingSched = await tx.advanceRepaymentSchedule.findFirst({
          where: {
            status: 'PENDING',
            advance: {
              employeeId: empId,
              status: { in: ['DISBURSED', 'PARTIALLY_REPAID'] },
              repaymentMethod: 'SALARY_DEDUCTION',
            },
          },
          orderBy: { installmentNumber: 'asc' },
          include: { advance: true },
        });

        if (pendingSched) {
          const amt = Number(line.amount);
          await tx.advanceRepaymentSchedule.update({
            where: { id: pendingSched.id },
            data: {
              status: 'DEDUCTED',
              payrunId,
              deductedAt: new Date(),
              repaidAmount: amt,
            },
          });

          const adv = pendingSched.advance;
          const newRepaid = Number(adv.repaidAmount) + amt;
          const newOutstanding = Math.max(0, Number(adv.outstandingAmount) - amt);
          const newStatus = newOutstanding <= 0 ? 'FULLY_REPAID' : 'PARTIALLY_REPAID';

          await tx.employeeAdvance.update({
            where: { id: adv.id },
            data: {
              repaidAmount: newRepaid,
              outstandingAmount: newOutstanding,
              status: newStatus,
            },
          });

          await tx.advanceAudit.create({
            data: {
              advanceId: adv.id,
              userId: actorId,
              action: 'PAYROLL_DEDUCTION',
              notes: `Installment #${pendingSched.installmentNumber} of ₹${amt} recovered via Payrun. Remaining outstanding: ₹${newOutstanding}.`,
            },
          });
        }
      }
    }
    if (action === 'CANCEL') {
      // A cancelled run never finalized: its draft/computed payslips are
      // meaningless and are removed (lines + warnings cascade).
      await tx.payslip.deleteMany({ where: { payrunId } });
    }

    const payrun = await tx.payrun.findUnique({ where: { id: payrunId } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: `PAYRUN_${action}`,
        entity: 'payrun',
        entityId: payrunId,
        payload: { from: transition.from, to: transition.to },
      },
    });
    return toPublicPayrun(payrun);
  }).then(async (updated) => {
    await invalidateCachePattern('payslip:detail:*');
    return updated;
  });
}

export async function deletePayrun(payrunId, actorId, organizationId = null) {
  const payrun = await prisma.payrun.findFirst({
    where: { id: payrunId, ...(organizationId ? { organizationId } : {}) },
  });
  if (!payrun) {
    throw new AppError(404, 'NOT_FOUND', 'Payrun not found');
  }

  return prisma.$transaction(async (tx) => {
    const payslips = await tx.payslip.findMany({
      where: { payrunId },
      select: { id: true },
    });
    const slipIds = payslips.map((s) => s.id);
    if (slipIds.length > 0) {
      await tx.payslipLine.deleteMany({ where: { payslipId: { in: slipIds } } });
      await tx.payrollWarning.deleteMany({ where: { payslipId: { in: slipIds } } });
      await tx.payslip.deleteMany({ where: { payrunId } });
    }
    await tx.payrunEmployee.deleteMany({ where: { payrunId } });
    await tx.payrollWarning.deleteMany({ where: { payrunId } });
    await tx.payrun.delete({ where: { id: payrunId } });

    await writeAudit(
      {
        action: 'PAYRUN_DELETED',
        entity: 'payrun',
        entity_id: payrunId,
        payload: {
          name: payrun.name,
          status: payrun.status,
          period_start: payrun.periodStart,
          period_end: payrun.periodEnd,
        },
      },
      actorId,
      tx
    );

    return { id: payrunId, name: payrun.name };
  });
}

export { getEligibility };
export { dispatchPayrunPayslips } from './dispatch.service.js';

