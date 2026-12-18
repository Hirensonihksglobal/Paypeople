import { AppError } from '../../shared/errors.js';
import { prisma } from '../../shared/prisma.js';
import { getCache, setCache } from '../../shared/redis.js';

const PUBLISHED_STATUSES = ['VALIDATED', 'PAID'];

// Detail include: employee + org + contract + payrun + rules so calculation inputs & formulas are transparent.
const detailInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      panNumber: true,
      organizationId: true,
      department: { select: { name: true, code: true } },
      job: { select: { name: true } },
      organization: { select: { id: true, name: true, code: true, logoUrl: true, currency: true } },
    },
  },
  contract: {
    select: {
      id: true,
      reference: true,
      wage: true,
      contractType: true,
      startDate: true,
      endDate: true,
      workingSchedule: { select: { id: true, name: true, weeklyHours: true } },
    },
  },
  payrun: {
    select: {
      id: true,
      name: true,
      status: true,
      computedAt: true,
      validatedAt: true,
      paidAt: true,
      structure: { select: { id: true, name: true, code: true } },
    },
  },
  lines: {
    include: {
      rule: {
        select: {
          formula: true,
          condition: true,
          computationType: true,
          fixedAmount: true,
          percentage: true,
          baseCode: true,
        },
      },
    },
    orderBy: [{ sequence: 'asc' }, { code: 'asc' }],
  },
};

const listInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      panNumber: true,
      organizationId: true,
      department: { select: { name: true, code: true } },
      job: { select: { name: true } },
      organization: { select: { id: true, name: true, code: true, logoUrl: true, currency: true } },
    },
  },
  contract: {
    select: { id: true, reference: true },
  },
  lines: { orderBy: [{ sequence: 'asc' }, { code: 'asc' }] },
};

function summarizeBreakdown(lines = []) {
  let basic = 0;
  let hra = 0;
  let overtime = 0;
  let bonus = 0;
  let otherAllowances = 0;
  let taxDeduction = 0;
  let otherDeductions = 0;

  for (const line of lines) {
    const code = String(line.code || '').toUpperCase();
    const cat = String(line.category || '').toUpperCase();
    const amt = Math.abs(Number(line.amount || 0));

    if (cat === 'BASIC' || code === 'BASIC' || code === 'STIPEND' || code === 'CONSULTING_FEE') {
      basic += amt;
    } else if (code === 'HRA') {
      hra += amt;
    } else if (code === 'OT_PAY' || code === 'OVERTIME' || code === 'OT') {
      overtime += amt;
    } else if (code.includes('BONUS') || code.includes('INCENTIVE') || code === 'COMMISSION') {
      bonus += amt;
    } else if (cat === 'ALLOWANCE') {
      otherAllowances += amt;
    } else if (cat === 'DEDUCTION' || cat === 'EMPLOYER_CONTRIB') {
      if (code.includes('TDS') || code.includes('TAX') || code === 'PT') {
        taxDeduction += amt;
      } else {
        otherDeductions += amt;
      }
    }
  }

  return {
    basic_salary: Number(basic.toFixed(2)),
    hra: Number(hra.toFixed(2)),
    allowances: Number(otherAllowances.toFixed(2)),
    overtime_earnings: Number(overtime.toFixed(2)),
    bonus_earnings: Number(bonus.toFixed(2)),
    tax_deduction: Number(taxDeduction.toFixed(2)),
    other_deductions: Number(otherDeductions.toFixed(2)),
  };
}

// Decimals -> numbers at the API boundary.
function toPublicPayslip(payslip, { withLines = false, leaveDays = 0, periodMetrics = null } = {}) {
  const firstName = payslip.employee?.firstName || '';
  const lastName = payslip.employee?.lastName || '';
  const empName = `${firstName} ${lastName}`.trim() || 'Employee';
  const empCode = payslip.employee?.employeeCode || '';
  const contractRef = payslip.contract?.reference || null;
  const lines = (payslip.lines || []).map(toPublicLine);
  const breakdown = summarizeBreakdown(lines);

  const periodStart = payslip.periodStart ? new Date(payslip.periodStart) : null;
  const periodEnd = payslip.periodEnd ? new Date(payslip.periodEnd) : null;
  const workingDays =
    periodStart && periodEnd
      ? Math.max(1, Math.round((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
      : Number(payslip.workedDays || 0);

  const contractWage = payslip.contract?.wage != null ? Number(payslip.contract.wage) : null;
  const calculationInputs = periodMetrics
    ? {
        contract_wage: contractWage,
        contract_type: payslip.contract?.contractType || null,
        schedule_name: payslip.contract?.workingSchedule?.name || null,
        weekly_hours: payslip.contract?.workingSchedule?.weeklyHours != null
          ? Number(payslip.contract.workingSchedule.weeklyHours)
          : 40,
        period_days: workingDays,
        present_days: Number(payslip.workedDays),
        leave_days: Number(leaveDays || 0),
        worked_hours: periodMetrics.worked_hours,
        overtime_hours: periodMetrics.overtime_hours,
        wfo_days: periodMetrics.wfo_days,
        wfh_days: periodMetrics.wfh_days,
      }
    : null;

  const base = {
    id: payslip.id,
    payrun_id: payslip.payrunId,
    employee_id: payslip.employeeId,
    employee_name: empName,
    employee_code: empCode,
    department: payslip.employee?.department?.name || 'General',
    designation: payslip.employee?.job?.name || 'Staff Member',
    pan_number: payslip.employee?.panNumber || null,
    organization: payslip.employee?.organization
      ? {
          id: payslip.employee.organization.id,
          name: payslip.employee.organization.name,
          code: payslip.employee.organization.code,
          logo_url: payslip.employee.organization.logoUrl || null,
        }
      : null,
    employee: payslip.employee
      ? {
          id: payslip.employee.id,
          first_name: firstName,
          last_name: lastName,
          employee_code: empCode,
          department: payslip.employee.department?.name || null,
          designation: payslip.employee.job?.name || null,
          pan_number: payslip.employee.panNumber || null,
          organization_id: payslip.employee.organizationId || null,
        }
      : null,
    contract_ref: contractRef,
    contract: payslip.contract
      ? {
          id: payslip.contract.id,
          contract_ref: contractRef,
          reference: contractRef,
          wage: contractWage,
          contract_type: payslip.contract.contractType || null,
          weekly_hours: payslip.contract.workingSchedule?.weeklyHours != null
            ? Number(payslip.contract.workingSchedule.weeklyHours)
            : null,
        }
      : null,
    period_start: payslip.periodStart,
    period_end: payslip.periodEnd,
    working_days: workingDays,
    present_days: Number(payslip.workedDays),
    worked_days: Number(payslip.workedDays),
    leave_days: Number(leaveDays || 0),
    gross: Number(payslip.gross),
    gross_salary: Number(payslip.gross),
    deductions: Number(payslip.deductions),
    total_deductions: Number(payslip.deductions),
    net: Number(payslip.net),
    net_salary: Number(payslip.net),
    currency: payslip.currency,
    status: payslip.status,
    breakdown,
    ...(calculationInputs ? { calculation_inputs: calculationInputs } : {}),
    email_sent_at: payslip.emailSentAt,
    created_at: payslip.createdAt,
  };
  if (!withLines) return base;
  return {
    ...base,
    payrun: payslip.payrun
      ? {
          id: payslip.payrun.id,
          name: payslip.payrun.name,
          status: payslip.payrun.status,
          computed_at: payslip.payrun.computedAt,
          validated_at: payslip.payrun.validatedAt,
          paid_at: payslip.payrun.paidAt,
          structure: payslip.payrun.structure,
        }
      : null,
    lines,
  };
}

function buildLineCalculationExplanation(line, rate, baseAmount) {
  const code = String(line.code || '').toUpperCase();
  if (code === 'OT_PAY' && rate != null && baseAmount != null) {
    return `${rate}× rate × ₹${baseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/hr base`;
  }
  if (line.computationType === 'PERCENTAGE' && rate != null) {
    const baseLabel = line.rule?.baseCode || 'base';
    const baseText =
      baseAmount != null
        ? `₹${baseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : baseLabel;
    return `${rate}% × ${baseText}${line.rule?.baseCode ? ` (${line.rule.baseCode})` : ''}`;
  }
  if (line.computationType === 'FIXED') {
    return 'Fixed monthly rule';
  }
  if (line.computationType === 'FORMULA') {
    if (line.rule?.formula) {
      return `Formula: ${line.rule.formula}`;
    }
    return 'Calculated via rule formula';
  }
  return '—';
}

function toPublicLine(line) {
  const rate = line.rate == null ? null : Number(line.rate);
  const baseAmount = line.baseAmount == null ? null : Number(line.baseAmount);
  return {
    code: line.code,
    name: line.name,
    category: line.category,
    sequence: line.sequence,
    amount: Number(line.amount),
    rate,
    base_amount: baseAmount,
    computation_type: line.computationType,
    formula: line.rule?.formula || null,
    base_code: line.rule?.baseCode || null,
    condition: line.rule?.condition || null,
    calculation_explanation: buildLineCalculationExplanation(line, rate, baseAmount),
  };
}

// Map API filters to Prisma where-clause fields.
function buildWhere(filters) {
  return {
    ...(filters.organization_id ? { organizationId: filters.organization_id } : {}),
    ...(filters.payrun_id ? { payrunId: filters.payrun_id } : {}),
    ...(filters.employee_id ? { employeeId: filters.employee_id } : {}),
    ...(filters.period_start ? { periodStart: { gte: new Date(filters.period_start) } } : {}),
    ...(filters.period_end ? { periodEnd: { lte: new Date(filters.period_end) } } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
}

export async function listPayslips(filters) {
  const where = buildWhere(filters);
  const payslips = await prisma.payslip.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: (filters.page - 1) * filters.limit,
    take: filters.limit,
    include: listInclude,
  });
  return payslips.map((payslip) => toPublicPayslip(payslip));
}

async function getLeaveDaysForPeriod(employeeId, periodStart, periodEnd) {
  if (!employeeId || !periodStart || !periodEnd) return 0;
  const agg = await prisma.timeOffRequest.aggregate({
    where: {
      employeeId,
      status: 'APPROVED',
      dateFrom: { lte: new Date(periodEnd) },
      dateTo: { gte: new Date(periodStart) },
    },
    _sum: { days: true },
  });
  return Number(agg._sum?.days || 0);
}

async function getPeriodCalculationMetrics(employeeId, periodStart, periodEnd) {
  if (!employeeId || !periodStart || !periodEnd) {
    return { worked_hours: 0, overtime_hours: 0, wfo_days: 0, wfh_days: 0 };
  }
  const rows = await prisma.attendance.findMany({
    where: {
      employeeId,
      attendanceDate: { gte: new Date(periodStart), lte: new Date(periodEnd) },
    },
    select: {
      workedHours: true,
      overtimeHours: true,
      approvedOvertimeHours: true,
      overtimeApproved: true,
      workLocation: true,
    },
  });
  let workedHours = 0;
  let overtimeHours = 0;
  let wfoDays = 0;
  let wfhDays = 0;
  for (const r of rows) {
    workedHours += Number(r.workedHours ?? 0);
    if (r.overtimeApproved !== false) {
      overtimeHours += Number(r.approvedOvertimeHours ?? r.overtimeHours ?? 0);
    }
    const loc = String(r.workLocation || 'OFFICE').toUpperCase();
    if (loc === 'HOME') wfhDays += 1;
    else if (loc === 'OFFICE') wfoDays += 1;
  }
  return {
    worked_hours: Number(workedHours.toFixed(2)),
    overtime_hours: Number(overtimeHours.toFixed(2)),
    wfo_days: wfoDays,
    wfh_days: wfhDays,
  };
}

async function loadDetailedPayslip(payslipId, organizationId = null) {
  const cacheKey = `payslip:detail:${organizationId || 'any'}:${payslipId}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const payslip = await prisma.payslip.findFirst({
    where: {
      id: payslipId,
      ...(organizationId ? { organizationId } : {}),
    },
    include: detailInclude,
  });
  if (!payslip) {
    throw new AppError(404, 'NOT_FOUND', 'Payslip not found');
  }
  const [leaveDays, periodMetrics] = await Promise.all([
    getLeaveDaysForPeriod(payslip.employeeId, payslip.periodStart, payslip.periodEnd),
    getPeriodCalculationMetrics(payslip.employeeId, payslip.periodStart, payslip.periodEnd),
  ]);
  const result = toPublicPayslip(payslip, { withLines: true, leaveDays, periodMetrics });
  const ttl = PUBLISHED_STATUSES.includes(payslip.status) ? 120 : 20;
  await setCache(cacheKey, result, ttl);
  return result;
}

export async function getPayslip(payslipId, organizationId = null) {
  return loadDetailedPayslip(payslipId, organizationId);
}

export async function listMyPayslips(employeeId, filters = {}) {
  if (!employeeId) {
    throw new AppError(404, 'NOT_FOUND', 'No employee linked to this account');
  }

  const where = {
    employeeId,
    status: { in: PUBLISHED_STATUSES },
  };

  if (filters.financial_year) {
    const startYr = parseInt(String(filters.financial_year).slice(0, 4), 10);
    if (!isNaN(startYr)) {
      where.periodStart = {
        gte: new Date(Date.UTC(startYr, 3, 1)),
        lte: new Date(Date.UTC(startYr + 1, 2, 31, 23, 59, 59)),
      };
    }
  }

  let payslips = await prisma.payslip.findMany({
    where,
    orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
    include: listInclude,
  });

  if (filters.month) {
    const mStr = String(filters.month);
    if (/^\d{4}-\d{2}$/.test(mStr)) {
      payslips = payslips.filter((p) => new Date(p.periodStart).toISOString().slice(0, 7) === mStr);
    } else {
      const mNum = parseInt(mStr, 10);
      if (mNum >= 1 && mNum <= 12) {
        payslips = payslips.filter((p) => new Date(p.periodStart).getUTCMonth() + 1 === mNum);
      }
    }
  }

  return payslips.map((payslip) => toPublicPayslip(payslip, { withLines: true }));
}

// Self-service detail: only published/finalized payslips for the owning employee.
export async function getMyPayslip(payslipId, employeeId) {
  if (!employeeId) {
    throw new AppError(404, 'NOT_FOUND', 'No employee linked to this account');
  }
  const payslip = await loadDetailedPayslip(payslipId).catch((err) => {
    if (err.code === 'NOT_FOUND') return null;
    throw err;
  });
  if (!payslip || payslip.employee_id !== employeeId || !PUBLISHED_STATUSES.includes(payslip.status)) {
    throw new AppError(404, 'NOT_FOUND', 'Payslip not found');
  }
  return payslip;
}

// PDF self-service ownership check: returns 403 on wrong owner or unpublished payslip.
export async function getOwnedPayslip(payslipId, employeeId) {
  if (!employeeId) {
    throw new AppError(404, 'NOT_FOUND', 'No employee linked to this account');
  }
  const payslip = await loadDetailedPayslip(payslipId);
  if (payslip.employee_id !== employeeId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only access your own payslip');
  }
  if (!PUBLISHED_STATUSES.includes(payslip.status)) {
    throw new AppError(403, 'FORBIDDEN', 'Only published/finalized payslips can be downloaded');
  }
  return payslip;
}

