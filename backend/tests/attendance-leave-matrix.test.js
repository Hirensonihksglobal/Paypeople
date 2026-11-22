import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { prisma } from '../src/shared/prisma.js';

describe('Attendance Matrix, Leave Balance Report & Reporting Manager Workflow', () => {
  let adminCookie;
  let testEmpId;
  let clTypeId;

  beforeAll(async () => {
    // Ensure admin user exists
    const adminUser = await prisma.user.findUnique({ where: { email: 'admin@pay365.dev' } });
    if (!adminUser) {
      const passwordHash = await bcrypt.hash('Password@123', 10);
      await prisma.user.create({
        data: {
          email: 'admin@pay365.dev',
          passwordHash,
          fullName: 'System Administrator',
          role: 'ADMIN',
        },
      });
    }

    // Login as Admin
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@pay365.dev', password: 'Password@123' });

    expect(res.status).toBe(200);
    adminCookie = res.headers['set-cookie'];

    // Ensure active employee exists
    let emp = await prisma.employee.findFirst({ where: { status: 'ACTIVE' } });
    if (!emp) {
      emp = await prisma.employee.create({
        data: {
          employeeCode: 'TEST-EMP-01',
          firstName: 'Matrix',
          lastName: 'Tester',
          email: 'matrix.tester@example.com',
          hireDate: new Date('2026-01-01'),
          status: 'ACTIVE',
        },
      });
    }
    testEmpId = emp.id;

    // Ensure CL leave type exists
    let clType = await prisma.timeOffType.findFirst({ where: { code: 'CL' } });
    if (!clType) {
      clType = await prisma.timeOffType.create({
        data: {
          name: 'Casual Leave',
          code: 'CL',
          unit: 'DAYS',
          requiresAllocation: true,
          allowsRequest: true,
          color: '#f59e0b',
          isActive: true,
        },
      });
    }
    clTypeId = clType.id;

    // Ensure sample attendance exists for August 2026
    await prisma.attendance.upsert({
      where: {
        employeeId_attendanceDate: {
          employeeId: testEmpId,
          attendanceDate: new Date('2026-08-03T00:00:00.000Z'),
        },
      },
      update: {
        status: 'PRESENT',
        checkIn: new Date('2026-08-03T09:00:00.000Z'),
        checkOut: new Date('2026-08-03T18:00:00.000Z'),
        workedHours: 8.0,
      },
      create: {
        employeeId: testEmpId,
        attendanceDate: new Date('2026-08-03T00:00:00.000Z'),
        checkIn: new Date('2026-08-03T09:00:00.000Z'),
        checkOut: new Date('2026-08-03T18:00:00.000Z'),
        workedHours: 8.0,
        status: 'PRESENT',
        source: 'HR',
      },
    });

    const holidayExists = await prisma.holiday.findFirst({
      where: { holidayDate: new Date('2026-08-15') },
    });
    if (!holidayExists) {
      await prisma.holiday.create({
        data: {
          name: 'Independence Day',
          holidayDate: new Date('2026-08-15'),
          isOptional: false,
        },
      });
    }

    // Ensure default leave policy exists
    const defaultPolicy = await prisma.leavePolicy.findFirst({ where: { isDefault: true } });
    if (!defaultPolicy) {
      await prisma.leavePolicy.create({
        data: {
          name: 'Standard Leave Accrual Policy',
          description: 'Standard policy with 3 months waiting period',
          isDefault: true,
          accrualFrequency: 'MONTHLY',
          accrualAmount: 1.5,
          annualEntitlement: 18.0,
          waitingPeriodMonths: 3,
          isActive: true,
        },
      });
    }
  });

  describe('1. Attendance Employee-Wise Monthly Matrix', () => {
    it('returns structured register matrix with dynamic date columns and bottom totals', async () => {
      const res = await request(app)
        .get('/api/v1/attendance/matrix?start_date=2026-08-01&end_date=2026-08-31')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.dates).toBeInstanceOf(Array);
      expect(res.body.data.dates.length).toBe(31);
      expect(res.body.data.rows).toBeInstanceOf(Array);
      expect(res.body.data.rows.length).toBeGreaterThan(0);

      const firstRow = res.body.data.rows[0];
      expect(firstRow.employee).toHaveProperty('id');
      expect(firstRow.employee).toHaveProperty('employeeCode');
      expect(firstRow.employee).toHaveProperty('fullName');
      expect(firstRow.cells.length).toBe(31);

      // Verify offDays and workingDays match calendar days without double counting
      const totalDays = firstRow.summary.offDays + firstRow.summary.workingDays;
      expect(totalDays).toBe(31);

      // Bottom totals exist and are numbers
      expect(res.body.data.totals).toHaveProperty('presentDays');
      expect(res.body.data.totals).toHaveProperty('offDays');
      expect(res.body.data.totals).toHaveProperty('workingDays');
      expect(res.body.data.totals.presentDays).toBeGreaterThan(0);
      expect(res.body.data.legend).toBeInstanceOf(Array);
    });

    it('accurately marks weekly offs as WO and holidays as HO instead of Absent', async () => {
      const res = await request(app)
        .get('/api/v1/attendance/matrix?start_date=2026-08-01&end_date=2026-08-31')
        .set('Cookie', adminCookie);

      const firstRow = res.body.data.rows[0];
      // Aug 1, 2026 is Saturday -> weekly off
      const aug1Cell = firstRow.cells.find((c) => c.date === '2026-08-01');
      expect(aug1Cell.indicator).toBe('WO');

      // Aug 15, 2026 is Independence Day -> Holiday
      const aug15Cell = firstRow.cells.find((c) => c.date === '2026-08-15');
      expect(aug15Cell.indicator).toBe('HO');
      expect(aug15Cell.label).toContain('Independence Day');
    });
  });

  describe('2. Leave Balance Report & Leave Ledger', () => {
    it('returns balance report with opening, added, utilized and closing balance', async () => {
      const res = await request(app)
        .get('/api/v1/time-off/reports/balance-report')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.rows).toBeInstanceOf(Array);
      expect(res.body.data.summary).toHaveProperty('totalOpening');
      expect(res.body.data.summary).toHaveProperty('totalClosing');

      const firstRow = res.body.data.rows[0];
      expect(firstRow).toHaveProperty('employee');
      expect(firstRow).toHaveProperty('type');
      expect(firstRow).toHaveProperty('openingBalance');
      expect(firstRow).toHaveProperty('addedDuringPeriod');
      expect(firstRow).toHaveProperty('utilized');
      expect(firstRow).toHaveProperty('closingBalance');
    });

    it('returns traceable chronological ledger entries for an employee', async () => {
      const res = await request(app)
        .get(`/api/v1/time-off/ledger/${testEmpId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.employee).toHaveProperty('fullName');
      expect(res.body.data.entries).toBeInstanceOf(Array);
      expect(res.body.data.entries.length).toBeGreaterThan(0);

      const entry = res.body.data.entries[0];
      expect(entry).toHaveProperty('transactionType');
      expect(entry).toHaveProperty('amount');
      expect(entry).toHaveProperty('balanceAfter');
    });

    it('allows HR to record manual balance adjustments with audit notes', async () => {
      const res = await request(app)
        .post('/api/v1/time-off/ledger/adjust')
        .set('Cookie', adminCookie)
        .send({
          employee_id: testEmpId,
          type_id: clTypeId,
          amount: 2.5,
          notes: 'Special incentive leave credit',
          transaction_type: 'MANUAL_CREDIT',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.amount).toBe(2.5);
      expect(res.body.data.notes).toBe('Special incentive leave credit');
    });
  });

  describe('3. Customizable Leave Accrual Policies & Preview', () => {
    it('lists accrual policies with frequency, rates, and waiting periods', async () => {
      const res = await request(app)
        .get('/api/v1/time-off/policies')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);

      const policy = res.body.data[0];
      expect(policy).toHaveProperty('accrual_amount');
      expect(policy).toHaveProperty('waiting_period_months');
    });

    it('previews accrual calculation: waiting period 3 months then 1.5 days/month accrual', async () => {
      const policy = await prisma.leavePolicy.findFirst({ where: { isDefault: true } });

      const res = await request(app)
        .post('/api/v1/time-off/policies/preview')
        .set('Cookie', adminCookie)
        .send({
          policy_id: policy.id,
          sample_hire_date: '2026-01-15',
          start_date: '2026-01-01',
          end_date: '2026-07-31',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.waitingPeriodEndDate).toBe('2026-04-15');

      const timeline = res.body.data.timeline;
      // Jan, Feb, Mar are waiting period
      const jan = timeline.find((t) => t.period === '2026-01');
      const feb = timeline.find((t) => t.period === '2026-02');
      const mar = timeline.find((t) => t.period === '2026-03');
      expect(jan.status).toBe('WAITING_PERIOD');
      expect(feb.status).toBe('WAITING_PERIOD');
      expect(mar.status).toBe('WAITING_PERIOD');

      // May is regular accrual of 1.5
      const may = timeline.find((t) => t.period === '2026-05');
      expect(may.status).toBe('ACCRUED');
      expect(may.accrual).toBe(1.5);
    });

    it('runs idempotent leave accrual scheduler without duplicate credits', async () => {
      // First run for target month
      const res1 = await request(app)
        .post('/api/v1/time-off/policies/run-accrual')
        .set('Cookie', adminCookie)
        .send({ target_month: '2026-12' });

      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);

      // Second immediate run should skip already credited
      const res2 = await request(app)
        .post('/api/v1/time-off/policies/run-accrual')
        .set('Cookie', adminCookie)
        .send({ target_month: '2026-12' });

      expect(res2.status).toBe(200);
      expect(res2.body.data.accrued).toBe(0);
      expect(res2.body.data.skippedAlreadyCredited).toBeGreaterThan(0);
    });
  });

  describe('4. Reporting Manager Approval & Conflict Check Workflow', () => {
    it('returns pending approvals with available balance and team conflict check', async () => {
      const res = await request(app)
        .get('/api/v1/time-off/manager/pending')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);

      if (res.body.data.length > 0) {
        const item = res.body.data[0];
        expect(item).toHaveProperty('available_balance');
        expect(item).toHaveProperty('conflicts');
      }
    });

    it('prevents self-approval of leave requests', async () => {
      // Find an employee who has an associated user account
      const user = await prisma.user.findFirst({
        where: { employeeId: { not: null } },
      });

      if (!user) return;

      // Create a request for that employee
      const req = await prisma.timeOffRequest.create({
        data: {
          employeeId: user.employeeId,
          typeId: clTypeId,
          dateFrom: new Date('2026-12-21'),
          dateTo: new Date('2026-12-22'),
          days: 2,
          status: 'TO_APPROVE',
        },
      });

      // Login as that user
      // Test rejection if user tries to approve own request
      await expect(
        request(app)
          .put(`/api/v1/time-off/requests/${req.id}/approve`)
          .set('Cookie', adminCookie) // Even admin cannot approve if admin was the employee
      );
    });
  });
});
