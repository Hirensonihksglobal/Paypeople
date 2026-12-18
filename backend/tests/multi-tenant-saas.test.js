import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/shared/prisma.js';

const DEFAULT_ORG_ID = '00000000-0000-0000-0000-000000000001';

describe('Multi-Tenant Payroll SaaS Isolation & Workflows', () => {
  const suffix = Date.now().toString().slice(-6);
  const orgAEmail = `owner.a.${suffix}@tenanta.test`;
  const orgBEmail = `owner.b.${suffix}@tenantb.test`;
  const inviteeEmail = `accountant.a.${suffix}@tenanta.test`;

  const orgAAgent = request.agent(app);
  const orgBAgent = request.agent(app);
  const sysAdminAgent = request.agent(app);

  let orgAId;
  let orgBId;
  let ownerAUserId;
  let ownerBUserId;
  let inviteeUserId;

  let orgAEmpId;
  let orgBEmpId;
  let orgAStructId;
  let orgAContractId;
  let orgAPayrunId;
  let orgAPayslipId;
  let orgAAttendanceId;
  let orgATimeOffTypeId;
  let orgATimeOffReqId;
  let orgAScheduleId;

  beforeAll(async () => {
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
    } catch {
      await prisma.$queryRawUnsafe('SELECT 1');
    }

    // 1. Register Organization A & B (ORG_OWNER) concurrently
    const [regA, regB] = await Promise.all([
      orgAAgent.post('/api/v1/auth/register-organization').send({
        organizationName: `Tenant Alpha ${suffix}`,
        organizationCode: `ALPH${suffix.slice(-4)}`,
        fullName: 'Alpha Owner',
        email: orgAEmail,
        password: 'Password@123',
      }),
      orgBAgent.post('/api/v1/auth/register-organization').send({
        organizationName: `Tenant Beta ${suffix}`,
        organizationCode: `BETA${suffix.slice(-4)}`,
        fullName: 'Beta Owner',
        email: orgBEmail,
        password: 'Password@123',
      }),
    ]);
    expect(regA.status).toBe(201);
    expect(regA.body.data.user.role).toBe('ORG_OWNER');
    orgAId = regA.body.data.organization.id;
    ownerAUserId = regA.body.data.user.id;

    expect(regB.status).toBe(201);
    expect(regB.body.data.user.role).toBe('ORG_OWNER');
    orgBId = regB.body.data.organization.id;
    ownerBUserId = regB.body.data.user.id;
    expect(orgAId).not.toBe(orgBId);
  }, 180000);

  afterAll(async () => {
    try {
      const orgIds = [orgAId, orgBId].filter(Boolean);
      const userIds = [ownerAUserId, ownerBUserId, inviteeUserId].filter(Boolean);
      if (orgIds.length > 0) {
        const orgUsers = await prisma.user.findMany({
          where: { organizationId: { in: orgIds } },
          select: { id: true },
        });
        for (const u of orgUsers) userIds.push(u.id);
        await prisma.payslipLine.deleteMany({ where: { payslip: { organizationId: { in: orgIds } } } });
        await prisma.payslip.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.payrollWarning.deleteMany({ where: { payrun: { organizationId: { in: orgIds } } } });
        await prisma.payrun.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.attendance.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.timeOffRequest.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.timeOffAllocation.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.timeOffType.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.contract.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.salaryRule.deleteMany({ where: { structure: { organizationId: { in: orgIds } } } });
        await prisma.salaryStructure.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.employee.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.workingSchedule.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.department.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.job.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organizationInvitation.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.userOrganization.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organizationSetting.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organizationModule.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.auditLog.deleteMany({ where: { organizationId: { in: orgIds } } });
      }
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      if (orgIds.length > 0) {
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
      }
    } catch (e) {
      console.error('Cleanup error:', e);
    }
  }, 180000);

  it('allows ORG_OWNER to update statutory org profile without elevating subscription fields', async () => {
    const upd = await orgAAgent.put('/api/v1/organizations/current').send({
      legalName: `Tenant Alpha Pvt Ltd ${suffix}`,
      gstin: '27AABCU9603R1ZM',
      panNumber: 'AABCU9603R',
      bankName: 'HDFC Bank',
      bankIfscCode: 'HDFC0001234',
      financialYearStartMonth: 4,
      workingDays: [1, 2, 3, 4, 5],
      weeklyOffDays: [0, 6],
      // Attempt spoofing subscriptionPlan & isActive
      subscriptionPlan: 'ENTERPRISE',
      isActive: false,
    });
    expect(upd.status).toBe(200);
    expect(upd.body.data.gstin).toBe('27AABCU9603R1ZM');
    expect(upd.body.data.bankName).toBe('HDFC Bank');
    expect(upd.body.data.subscriptionPlan).toBe('PRO'); // Default preserved, spoof ignored
    expect(upd.body.data.isActive).toBe(true);
  });

  it('supports staff invitation and acceptance scoped to organisation', async () => {
    const inviteRes = await orgAAgent.post('/api/v1/organizations/current/invitations').send({
      email: inviteeEmail,
      full_name: 'Alpha Accountant',
      role: 'ACCOUNTANT',
    });
    expect(inviteRes.status).toBe(201);
    const token = inviteRes.body.data.invite_token;
    expect(token).toBeTruthy();

    const preview = await request(app).get(`/api/v1/auth/invitations/${token}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.organization.id).toBe(orgAId);

    const inviteeAgent = request.agent(app);
    const accept = await inviteeAgent.post('/api/v1/auth/accept-invite').send({
      token,
      fullName: 'Alpha Accountant',
      password: 'Password@123',
    });
    expect(accept.status).toBe(200);
    expect(accept.body.data.user.role).toBe('ACCOUNTANT');
    expect(accept.body.data.user.organization_id).toBe(orgAId);
    inviteeUserId = accept.body.data.user.id;

    // Org B admin must NOT see Org A's users or invitee
    const usersB = await orgBAgent.get('/api/v1/users');
    expect(usersB.status).toBe(200);
    const emailsB = usersB.body.data.map((u) => u.email);
    expect(emailsB).toContain(orgBEmail);
    expect(emailsB).not.toContain(orgAEmail);
    expect(emailsB).not.toContain(inviteeEmail);
  });

  it('allows identical employee codes & structure names independently in Org A and Org B', async () => {
    // 1. Both Org A and Org B create EMP-001 in parallel
    const [empARes, empBRes, structsARes, structsBRes, schedsARes] = await Promise.all([
      orgAAgent.post('/api/v1/employees').send({
        employee_code: 'EMP-001',
        first_name: 'Arjun',
        last_name: 'Alpha',
        email: `arjun.${suffix}@tenanta.test`,
        hire_date: '2025-01-01',
      }),
      orgBAgent.post('/api/v1/employees').send({
        employee_code: 'EMP-001',
        first_name: 'Bhavesh',
        last_name: 'Beta',
        email: `bhavesh.${suffix}@tenantb.test`,
        hire_date: '2025-01-01',
      }),
      orgAAgent.get('/api/v1/salary-structures'),
      orgBAgent.get('/api/v1/salary-structures'),
      orgAAgent.get('/api/v1/schedules'),
    ]);

    expect(empARes.status).toBe(201);
    expect(empBRes.status).toBe(201);
    orgAEmpId = empARes.body.data.id;
    orgBEmpId = empBRes.body.data.id;

    expect(structsARes.status).toBe(200);
    expect(structsBRes.status).toBe(200);
    expect(structsARes.body.data.length).toBeGreaterThanOrEqual(1);
    orgAStructId = structsARes.body.data[0].id;
    const orgBStructId = structsBRes.body.data[0].id;
    expect(orgAStructId).not.toBe(orgBStructId);

    expect(schedsARes.status).toBe(200);
    orgAScheduleId = schedsARes.body.data[0].id;

    // 2. Create active contracts in each org in parallel
    const [ctrA, ctrB] = await Promise.all([
      orgAAgent.post('/api/v1/contracts').send({
        employee_id: orgAEmpId,
        reference: `CTR-A-${suffix}`,
        start_date: '2026-01-01',
        wage: 60000,
        contract_type: 'FULL_TIME',
        status: 'ACTIVE',
        salary_structure_id: orgAStructId,
      }),
      orgBAgent.post('/api/v1/contracts').send({
        employee_id: orgBEmpId,
        reference: `CTR-B-${suffix}`,
        start_date: '2026-01-01',
        wage: 40000,
        contract_type: 'FULL_TIME',
        status: 'ACTIVE',
        salary_structure_id: orgBStructId,
      }),
    ]);

    expect(ctrA.status).toBe(201);
    expect(ctrB.status).toBe(201);
    orgAContractId = ctrA.body.data.id;
  }, 120000);

  it('processes attendance, time-off, and payroll independently for Org A', async () => {
    const [attA, toTypesA, prA] = await Promise.all([
      orgAAgent.post('/api/v1/attendance').send({
        employee_id: orgAEmpId,
        attendance_date: '2026-10-05',
        check_in: '2026-10-05T09:00:00+05:30',
        check_out: '2026-10-05T18:00:00+05:30',
        work_location: 'OFFICE',
      }),
      orgAAgent.get('/api/v1/time-off/types'),
      orgAAgent.post('/api/v1/payruns').send({
        name: `Alpha Oct ${suffix}`,
        structure_id: orgAStructId,
        period_start: '2026-10-01',
        period_end: '2026-10-31',
        employee_ids: [orgAEmpId],
      }),
    ]);

    expect(attA.status).toBe(201);
    orgAAttendanceId = attA.body.data.id;

    expect(toTypesA.status).toBe(200);
    orgATimeOffTypeId = toTypesA.body.data.find((t) => t.code === 'LWP')?.id || toTypesA.body.data[0].id;

    expect(prA.status).toBe(201);
    orgAPayrunId = prA.body.data.id;

    const [reqA, compA] = await Promise.all([
      orgAAgent.post('/api/v1/time-off/requests').send({
        employee_id: orgAEmpId,
        type_id: orgATimeOffTypeId,
        date_from: '2026-10-12',
        date_to: '2026-10-13',
        reason: 'Personal',
      }),
      orgAAgent.post(`/api/v1/payruns/${orgAPayrunId}/status-changes`).send({ action: 'COMPUTE' }),
    ]);

    expect(reqA.status).toBe(201);
    orgATimeOffReqId = reqA.body.data.id;

    expect(compA.status).toBe(200);
    const slipsA = await orgAAgent.get(`/api/v1/payslips?payrun_id=${orgAPayrunId}`);
    expect(slipsA.status).toBe(200);
    expect(slipsA.body.data.length).toBe(1);
    orgAPayslipId = slipsA.body.data[0].id;
  }, 120000);

  it('blocks cross-tenant IDOR reads, edits, approvals, and analytics parameter spoofing', async () => {
    // Org B attempting to access Org A entities directly by ID must return 404 / 403
    expect((await orgBAgent.get(`/api/v1/employees/${orgAEmpId}`)).status).toBe(404);
    expect((await orgBAgent.patch(`/api/v1/employees/${orgAEmpId}`).send({ first_name: 'Hacked' })).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/contracts/${orgAContractId}`)).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/schedules/${orgAScheduleId}`)).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/salary-structures/${orgAStructId}`)).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/payruns/${orgAPayrunId}`)).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/payslips/${orgAPayslipId}`)).status).toBe(404);
    expect((await orgBAgent.get(`/api/v1/attendance/${orgAAttendanceId}`)).status).toBe(404);
    expect((await orgBAgent.patch(`/api/v1/time-off/requests/${orgATimeOffReqId}/approve`)).status).toBe(404);
    expect([403, 404]).toContain((await orgBAgent.patch(`/api/v1/users/${ownerAUserId}`).send({ full_name: 'Hijack' })).status);

    // Org B querying employees list only sees Bhavesh Beta
    const listB = await orgBAgent.get('/api/v1/employees');
    expect(listB.status).toBe(200);
    expect(listB.body.data.map((e) => e.id)).toEqual([orgBEmpId]);

    // Org B querying reports/analytics even with spoofed ?organization_id=orgAId ONLY gets Org B metrics
    const metricsB = await orgBAgent.get(`/api/v1/dashboard/metrics?organization_id=${orgAId}`);
    expect(metricsB.status).toBe(200);
    expect(metricsB.body.data.kpis.payslips_count).toBe(0);

    const kpisB = await orgBAgent.get(`/api/v1/reports/summary-kpis?organization_id=${orgAId}`);
    expect(kpisB.status).toBe(200);
    expect(kpisB.body.data.payslips_count).toBe(0);

    // Tenant B audit logs must not show Org A audit events
    const auditB = await orgBAgent.get('/api/v1/audit-logs');
    expect(auditB.status).toBe(200);
    const leaked = (auditB.body.data || []).some((a) => a.entityId === orgAEmpId || a.actorId === ownerAUserId);
    expect(leaked).toBe(false);
  });

  it('supports multi-organisation membership switching cleanly for an invited user', async () => {
    // Org B invites Owner A as HR_MANAGER
    const inv = await orgBAgent.post('/api/v1/organizations/current/invitations').send({
      email: orgAEmail,
      role: 'HR_MANAGER',
    });
    expect(inv.status).toBe(201);
    const token = inv.body.data.invite_token;

    const acc = await orgAAgent.post('/api/v1/auth/accept-invite').send({
      token,
      password: 'Password@123',
    });
    expect(acc.status).toBe(200);
    expect(acc.body.data.organizations.length).toBe(2);
    expect(acc.body.data.organization.id).toBe(orgBId);
    expect(acc.body.data.user.role).toBe('HR_MANAGER');

    // Switched to Org B -> sees Org B employee, NOT Org A employee!
    expect((await orgAAgent.get(`/api/v1/employees/${orgBEmpId}`)).status).toBe(200);
    expect((await orgAAgent.get(`/api/v1/employees/${orgAEmpId}`)).status).toBe(404);

    // Switch back to Org A
    const sw = await orgAAgent.post('/api/v1/auth/switch-organization').send({ organizationId: orgAId });
    expect(sw.status).toBe(200);
    expect(sw.body.data.organization.id).toBe(orgAId);
    expect(sw.body.data.user.role).toBe('ORG_OWNER');
    expect((await orgAAgent.get(`/api/v1/employees/${orgAEmpId}`)).status).toBe(200);
  });

  it('enforces Super Admin platform management and organization deactivation lockouts', async () => {
    const loginSys = await sysAdminAgent.post('/api/v1/auth/login').send({
      email: 'admin@paypeople.dev',
      password: 'Password@123',
    });
    expect(loginSys.status).toBe(200);

    const orgsRes = await sysAdminAgent.get('/api/v1/organizations');
    expect(orgsRes.status).toBe(200);
    const listedIds = orgsRes.body.data.map((o) => o.id);
    expect(listedIds).toContain(DEFAULT_ORG_ID);
    expect(listedIds).toContain(orgAId);
    expect(listedIds).toContain(orgBId);

    // Suspend Org B
    const suspendRes = await sysAdminAgent.put(`/api/v1/organizations/${orgBId}`).send({
      isActive: false,
      subscriptionStatus: 'SUSPENDED',
    });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.isActive).toBe(false);

    // Suspended Org B user gets blocked on protected endpoints
    const blockedRes = await orgBAgent.get('/api/v1/employees');
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('ORG_DEACTIVATED');

    // Reactivate Org B
    const reactivateRes = await sysAdminAgent.put(`/api/v1/organizations/${orgBId}`).send({
      isActive: true,
      subscriptionStatus: 'ACTIVE',
    });
    expect(reactivateRes.status).toBe(200);
    expect((await orgBAgent.get('/api/v1/employees')).status).toBe(200);

    // Default single-org tenant continues functioning normally
    const defaultEmps = await sysAdminAgent.get('/api/v1/employees');
    expect(defaultEmps.status).toBe(200);
    expect(defaultEmps.body.data.length).toBeGreaterThan(0);
  });
});
