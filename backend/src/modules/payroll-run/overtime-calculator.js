import Decimal from 'decimal.js';

const round2 = (val) => new Decimal(val || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

const OVERTIME_CODE_SET = new Set(['OT', 'OVERTIME', 'OT_PAY', 'OVERTIME_PAY']);

function hasStructureOvertimePay(rules = [], lines = []) {
  const lineWithOt = lines.find(
    (l) => OVERTIME_CODE_SET.has(String(l.code || '').toUpperCase()) && Number(l.amount) > 0
  );
  if (lineWithOt) return true;

  return rules.some((r) => {
    const formula = String(r.formula || '').toLowerCase();
    const usesOtVar = formula.includes('overtime_hours') || formula.includes('overtime_pay');
    if (!usesOtVar) return false;
    const matchingLine = lines.find((l) => l.code === r.code);
    return matchingLine && Number(matchingLine.amount) > 0;
  });
}

/**
 * Computes overtime earnings based on organisation-level HRMS settings and
 * appends a single OT_PAY earning line when eligible, preventing duplicates.
 */
export function applyOvertimePayToResult({ result, rules = [], inputs = {}, hrmsSettings = {} }) {
  if (!result || !result.ok) return result;
  if (hrmsSettings.overtimePayEnabled === false) return result;

  const overtimeHours = Number(inputs.overtime_hours ?? 0);
  if (!Number.isFinite(overtimeHours) || overtimeHours <= 0) return result;

  // Duplicate overtime payment protection
  if (hasStructureOvertimePay(rules, result.lines)) {
    return result;
  }

  const stdDailyHours = Math.max(1, Number(hrmsSettings.overtimeStandardDailyHours || 8));
  const stdMonthlyDays = Math.max(1, Number(hrmsSettings.overtimeStandardMonthlyDays || 22));
  const wage = new Decimal(inputs.wage ?? 0);
  const hourlyBaseRate = wage.dividedBy(stdDailyHours * stdMonthlyDays);

  let otAmount;
  let appliedRate;
  if (
    hrmsSettings.overtimeRateType === 'FIXED_HOURLY' &&
    Number(hrmsSettings.overtimeFixedHourlyRate || 0) > 0
  ) {
    appliedRate = new Decimal(hrmsSettings.overtimeFixedHourlyRate);
    otAmount = round2(new Decimal(overtimeHours).times(appliedRate));
  } else {
    appliedRate = new Decimal(hrmsSettings.overtimeMultiplier ?? 1.5);
    otAmount = round2(new Decimal(overtimeHours).times(hourlyBaseRate).times(appliedRate));
  }

  if (otAmount.lte(0)) return result;

  const otNum = otAmount.toNumber();
  const nextGross = round2(new Decimal(result.gross).plus(otNum)).toNumber();
  const nextNet = round2(new Decimal(nextGross).minus(result.deductions)).toNumber();

  const updatedLines = result.lines.map((line) => {
    if (line.category === 'GROSS' || line.code === 'GROSS') {
      return { ...line, amount: nextGross };
    }
    if (line.category === 'NET' || line.code === 'NET') {
      return { ...line, amount: nextNet };
    }
    return line;
  });

  // Insert OT_PAY right before summary GROSS/DEDUCTION lines (sequence 46)
  updatedLines.push({
    code: 'OT_PAY',
    name: `Overtime Pay (${Number(overtimeHours.toFixed(2))} hrs)`,
    category: 'ALLOWANCE',
    sequence: 46,
    amount: otNum,
    rate: Number(appliedRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber()),
    base_amount: Number(round2(hourlyBaseRate).toNumber()),
    computation_type: 'FORMULA',
  });

  updatedLines.sort((a, b) => (a.sequence ?? 50) - (b.sequence ?? 50));

  return {
    ...result,
    gross: nextGross,
    net: nextNet,
    overtime_hours: Number(overtimeHours.toFixed(2)),
    overtime_pay: otNum,
    lines: updatedLines,
  };
}
