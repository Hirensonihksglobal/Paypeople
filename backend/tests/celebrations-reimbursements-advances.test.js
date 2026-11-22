import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/shared/prisma.js';

describe('Celebrations, Reimbursements & Advances Modules', () => {
  let adminCookie;
  let employeeCookie;
  let managerCookie;
  let defaultOrgId;
  let testEmployeeId;
  let testManagerId;
  let testCategoryId;
  let testAdvanceTypeId;

  beforeAll(async () => {
    // 1. Authenticate Admin
    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@pay365.dev', password: 'Password@123' });
    expect(adminRes.status).toBe(200);
    adminCookie = adminRes.headers['set-cookie'];
    defaultOrgId = adminRes.body.data.user.organization_id;

    // 2. Authenticate Employee (Alice Self)
    const empRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'employee@pay365.dev', password: 'Password@123' });
    expect(empRes.status).toBe(200);
    employeeCookie = empRes.headers['set-cookie'];
    testEmployeeId = empRes.body.data.user.employee_id;

    // 3. Authenticate Manager (Bob Other)
    const mgrRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'hr.manager@pay365.dev', password: 'Password@123' });
    expect(mgrRes.status).toBe(200);
    managerCookie = mgrRes.headers['set-cookie'];
    testManagerId = mgrRes.body.data.user.employee_id;

    // Ensure modules are enabled for default organization
    await prisma.organizationModule.upsert({
      where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'celebrations' } },
      update: { isEnabled: true, isAvailable: true },
      create: { organizationId: defaultOrgId, moduleId: 'celebrations', isEnabled: true, isAvailable: true },
    });
    await prisma.organizationModule.upsert({
      where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'reimbursements' } },
      update: { isEnabled: true, isAvailable: true },
      create: { organizationId: defaultOrgId, moduleId: 'reimbursements', isEnabled: true, isAvailable: true },
    });
    await prisma.organizationModule.upsert({
      where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'advances' } },
      update: { isEnabled: true, isAvailable: true },
      create: { organizationId: defaultOrgId, moduleId: 'advances', isEnabled: true, isAvailable: true },
    });

    // Ensure category and advance type exist
    const cat = await prisma.reimbursementCategory.findFirst({
      where: { organizationId: defaultOrgId, isActive: true },
    });
    testCategoryId = cat?.id;

    const advType = await prisma.advanceType.findFirst({
      where: { organizationId: defaultOrgId, isActive: true },
    });
    testAdvanceTypeId = advType?.id;
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 1. CELEBRATIONS & IMPORTANT DATES TESTS
  // ══════════════════════════════════════════════════════════════════════════
  describe('Celebrations & Important Dates', () => {
    it('GET /api/v1/celebrations/upcoming returns upcoming birthdays and work anniversaries', async () => {
      const res = await request(app)
        .get('/api/v1/celebrations/upcoming?days=365')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.events)).toBe(true);
      expect(res.body.data.events.length).toBeGreaterThan(0);

      const firstEvent = res.body.data.events[0];
      expect(firstEvent).toHaveProperty('eventTypeCode');
      expect(firstEvent).toHaveProperty('daysUntil');
      expect(firstEvent).toHaveProperty('employee');
    });

    it('Respects employee celebrationOptOut flag', async () => {
      // Set opt-out on test employee
      await prisma.employee.update({
        where: { id: testEmployeeId },
        data: { celebrationOptOut: true },
      });

      const res = await request(app)
        .get('/api/v1/celebrations/upcoming?days=365')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      const optOutEvents = res.body.data.events.filter(
        (e) => e.employee.id === testEmployeeId && ['BIRTHDAY', 'WORK_ANNIVERSARY'].includes(e.eventTypeCode)
      );
      expect(optOutEvents.length).toBe(0);

      // Revert opt-out
      await prisma.employee.update({
        where: { id: testEmployeeId },
        data: { celebrationOptOut: false },
      });
    });

    it('POST /api/v1/celebrations/run-engine runs idempotently without duplicate notifications', async () => {
      // Run once
      const run1 = await request(app)
        .post('/api/v1/celebrations/run-engine')
        .set('Cookie', adminCookie)
        .send({ target_date: '2026-11-25' });

      expect(run1.status).toBe(200);
      expect(run1.body.success).toBe(true);
      expect(run1.body.data).toHaveProperty('notificationsDispatched');

      // Run second time on same target date -> should skip duplicates
      const run2 = await request(app)
        .post('/api/v1/celebrations/run-engine')
        .set('Cookie', adminCookie)
        .send({ target_date: '2026-11-25' });

      expect(run2.status).toBe(200);
      expect(run2.body.data.notificationsDispatched).toBe(0);
      expect(run2.body.data.skippedDuplicates).toBeGreaterThanOrEqual(0);
    });

    it('GET /api/v1/celebrations/settings allows HR/Admin to inspect and update notification templates', async () => {
      const getRes = await request(app)
        .get('/api/v1/celebrations/settings')
        .set('Cookie', adminCookie);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.settings.length).toBeGreaterThan(0);

      const putRes = await request(app)
        .put('/api/v1/celebrations/settings/BIRTHDAY')
        .set('Cookie', adminCookie)
        .send({
          timingDays: 1,
          notifyManager: true,
          notifyEmployee: true,
          visibility: 'PUBLIC',
        });
      expect(putRes.status).toBe(200);
      expect(putRes.body.data.timingDays).toBe(1);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 2. EMPLOYEE REIMBURSEMENTS TESTS
  // ══════════════════════════════════════════════════════════════════════════
  describe('Employee Reimbursements', () => {
    let createdClaimId;

    it('POST /api/v1/reimbursements allows employee to submit a valid claim', async () => {
      const res = await request(app)
        .post('/api/v1/reimbursements')
        .set('Cookie', employeeCookie)
        .send({
          categoryId: testCategoryId,
          amount: 1250.00,
          expenseDate: '2026-11-20',
          description: 'Team technical documentation printing and client folder',
          receiptName: 'print_bill.pdf',
          receiptUrl: '/uploads/receipts/bill_1250.pdf',
          receiptSize: 51200,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.claimNumber).toMatch(/^CLM-2026-/);
      expect(Number(res.body.data.amount)).toBe(1250.00);
      createdClaimId = res.body.data.id;
    });

    it('Enforces category maximum limit', async () => {
      const res = await request(app)
        .post('/api/v1/reimbursements')
        .set('Cookie', employeeCookie)
        .send({
          categoryId: testCategoryId,
          amount: 9999999.00, // Exceeds limit
          expenseDate: '2026-11-20',
          description: 'Extravagant luxury dinner',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toMatch(/LIMIT_EXCEEDED/);
    });

    it('Prevents employees from approving their own claim', async () => {
      const res = await request(app)
        .post(`/api/v1/reimbursements/${createdClaimId}/manager-action`)
        .set('Cookie', employeeCookie)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(403);
    });

    it('POST /api/v1/reimbursements/:id/manager-action allows HR/Admin or Manager to approve claim', async () => {
      const res = await request(app)
        .post(`/api/v1/reimbursements/${createdClaimId}/manager-action`)
        .set('Cookie', adminCookie)
        .send({ action: 'APPROVE', notes: 'Approved expenses after inspecting receipt.' });

      expect(res.status).toBe(200);
      expect(['PENDING_FINANCE', 'APPROVED']).toContain(res.body.data.status);
    });

    it('POST /api/v1/reimbursements/:id/finance-action marks claim as PAID with transaction reference', async () => {
      const res = await request(app)
        .post(`/api/v1/reimbursements/${createdClaimId}/finance-action`)
        .set('Cookie', adminCookie)
        .send({
          action: 'MARK_PAID',
          paymentReference: 'NEFT-TEST-998822',
          paymentMethod: 'BANK_TRANSFER',
          paymentNotes: 'Settled via corporate HDFC account',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('PAID');
      expect(res.body.data.paymentReference).toBe('NEFT-TEST-998822');
    });

    it('GET /api/v1/reimbursements/reports aggregates expenses by category and department', async () => {
      const res = await request(app)
        .get('/api/v1/reimbursements/reports')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('byCategory');
      expect(res.body.data).toHaveProperty('byDepartment');
      expect(res.body.data).toHaveProperty('totalAmount');
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 3. EMPLOYEE ADVANCES TESTS
  // ══════════════════════════════════════════════════════════════════════════
  describe('Employee Advances', () => {
    let createdAdvanceId;

    it('POST /api/v1/advances allows employee to request an advance', async () => {
      const res = await request(app)
        .post('/api/v1/advances')
        .set('Cookie', employeeCookie)
        .send({
          typeId: testAdvanceTypeId,
          requestedAmount: 12000.00,
          installmentCount: 3,
          repaymentMethod: 'SALARY_DEDUCTION',
          repaymentStartDate: '2026-12-01',
          reason: 'Urgent medical assistance for family member',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.advanceNumber).toMatch(/^ADV-2026-/);
      expect(Number(res.body.data.requestedAmount)).toBe(12000.00);
      createdAdvanceId = res.body.data.id;
    });

    it('Manager action approves the advance request', async () => {
      const res = await request(app)
        .post(`/api/v1/advances/${createdAdvanceId}/manager-action`)
        .set('Cookie', adminCookie)
        .send({ action: 'APPROVE', notes: 'Approved advance request for 3 installments.' });

      expect(res.status).toBe(200);
      expect(['PENDING_FINANCE', 'APPROVED']).toContain(res.body.data.status);
    });

    it('Finance action approves and finalizes installment count', async () => {
      const res = await request(app)
        .post(`/api/v1/advances/${createdAdvanceId}/finance-action`)
        .set('Cookie', adminCookie)
        .send({ action: 'APPROVE', approvedAmount: 12000.00, installmentCount: 3 });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('APPROVED');
    });

    it('POST /api/v1/advances/:id/disburse disburses funds and creates repayment schedule installments', async () => {
      const res = await request(app)
        .post(`/api/v1/advances/${createdAdvanceId}/disburse`)
        .set('Cookie', adminCookie)
        .send({
          disbursedAmount: 12000.00,
          disbursementReference: 'NEFT-DISB-774411',
          repaymentStartDate: '2026-12-01',
          installmentCount: 3,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('DISBURSED');
      expect(Number(res.body.data.outstandingAmount)).toBe(12000.00);

      // Verify schedules were generated
      const advDetail = await request(app)
        .get(`/api/v1/advances/${createdAdvanceId}`)
        .set('Cookie', adminCookie);

      expect(advDetail.body.data.schedules.length).toBe(3);
      expect(advDetail.body.data.schedules[0].status).toBe('PENDING');
      expect(Number(advDetail.body.data.schedules[0].scheduledAmount)).toBe(4000.00);
    });

    it('POST /api/v1/advances/:id/repay records manual repayment and decrements outstanding balance', async () => {
      const res = await request(app)
        .post(`/api/v1/advances/${createdAdvanceId}/repay`)
        .set('Cookie', adminCookie)
        .send({
          amount: 4000.00,
          notes: 'Early payment cash settlement',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('PARTIALLY_REPAID');
      expect(Number(res.body.data.outstandingAmount)).toBe(8000.00);
      expect(Number(res.body.data.repaidAmount)).toBe(4000.00);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 4. MODULE DISABLED RESTRICTION & ISOLATION TESTS
  // ══════════════════════════════════════════════════════════════════════════
  describe('Module Disabled Restriction', () => {
    it('Blocks access when celebrations module is disabled for organization', async () => {
      // Disable celebrations
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'celebrations' } },
        data: { isEnabled: false },
      });

      // Employee attempts to access celebrations
      const res = await request(app)
        .get('/api/v1/celebrations/upcoming')
        .set('Cookie', employeeCookie);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MODULE_DISABLED');

      // Re-enable celebrations
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'celebrations' } },
        data: { isEnabled: true },
      });
    });

    it('Blocks access when reimbursements module is disabled for organization', async () => {
      // Disable reimbursements
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'reimbursements' } },
        data: { isEnabled: false },
      });

      const res = await request(app)
        .get('/api/v1/reimbursements')
        .set('Cookie', employeeCookie);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MODULE_DISABLED');

      // Re-enable
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'reimbursements' } },
        data: { isEnabled: true },
      });
    });

    it('Blocks access when advances module is disabled for organization', async () => {
      // Disable advances
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'advances' } },
        data: { isEnabled: false },
      });

      const res = await request(app)
        .get('/api/v1/advances')
        .set('Cookie', employeeCookie);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MODULE_DISABLED');

      // Re-enable
      await prisma.organizationModule.update({
        where: { organizationId_moduleId: { organizationId: defaultOrgId, moduleId: 'advances' } },
        data: { isEnabled: true },
      });
    });
  });
});
