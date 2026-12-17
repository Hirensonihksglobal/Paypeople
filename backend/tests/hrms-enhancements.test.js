import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import app from '../src/app.js';
import { prisma } from '../src/shared/prisma.js';
import { applyOvertimePayToResult } from '../src/modules/payroll-run/overtime-calculator.js';
import { calculateServiceDuration } from '../src/modules/employees/employees.service.js';

describe('HRMS & Payroll Enhancements (End-to-End & Unit Suite)', () => {
  const runId = Date.now();
  let testOrg;
  let adminUser;
  let managerUser;
  let emp1User;
  let emp2User;
  let dept;
  let job;
  let salaryStructure;
  let managerEmp;
  let emp1;
  let emp2;
  let adminAgent;
  let managerAgent;
  let emp1Agent;
  let emp2Agent;
  const createdDiskPaths = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash('TestPass@123', 4);

    testOrg = await prisma.organization.create({
      data: {
        name: `HRMS Test Org ${runId}`,
        code: `HRMS-${runId}`,
        slug: `hrms-test-${runId}`,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });

    // Enable all HRMS modules explicitly on the test organization
    const moduleIds = [
      'dashboard', 'employees', 'departments', 'contracts', 'attendance',
      'timeoff', 'payroll', 'reports', 'documents', 'performance', 'policies',
      'celebrations', 'reimbursements', 'advances', 'schedules', 'customization',
    ];
    await prisma.organizationModule.createMany({
      data: moduleIds.map((moduleId) => ({
        organizationId: testOrg.id,
        moduleId,
        isEnabled: true,
        settings: {},
      })),
    });

    dept = await prisma.department.create({
      data: {
        name: `Engineering-${runId}`,
        code: `D${String(runId).slice(-8)}`,
        organizationId: testOrg.id,
      },
    });
    job = await prisma.job.create({
      data: { name: `Software Engineer-${runId}`, organizationId: testOrg.id },
    });

    const schedule = await prisma.workingSchedule.create({
      data: {
        organizationId: testOrg.id,
        name: `Mon-Fri 8h ${runId}`,
        scheduleType: 'FULL_TIME',
        weeklyHours: 40,
        lines: {
          create: [1, 2, 3, 4, 5].map((dow) => ({
            dayOfWeek: dow,
            startMinutes: 540,
            endMinutes: 1080,
            breakMinutes: 60,
          })),
        },
      },
    });

    salaryStructure = await prisma.salaryStructure.create({
      data: {
        organizationId: testOrg.id,
        name: `Standard Monthly ${runId}`,
        code: `S${String(runId).slice(-8)}`,
        isActive: true,
        rules: {
          create: [
            { name: 'Basic Salary', code: 'BASIC', category: 'BASIC', sequence: 10, computationType: 'FORMULA', formula: 'wage' },
            { name: 'Gross Pay', code: 'GROSS', category: 'GROSS', sequence: 50, computationType: 'FORMULA', formula: 'BASIC' },
            { name: 'Net Pay', code: 'NET', category: 'NET', sequence: 90, computationType: 'FORMULA', formula: 'GROSS' },
          ],
        },
      },
    });

    adminUser = await prisma.user.create({
      data: {
        email: `admin-${runId}@test.dev`,
        passwordHash: hash,
        fullName: 'Org Admin',
        role: 'ORG_ADMIN',
        organizationId: testOrg.id,
      },
    });

    managerEmp = await prisma.employee.create({
      data: {
        organizationId: testOrg.id,
        employeeCode: `MGR-${runId}`.slice(0, 20),
        firstName: 'Maya',
        lastName: 'Manager',
        email: `mgr-${runId}@test.dev`,
        hireDate: new Date('2023-01-15T00:00:00Z'),
        status: 'ACTIVE',
        departmentId: dept.id,
        jobId: job.id,
        workingScheduleId: schedule.id,
        panNumber: 'ABCDE1234F',
        workBranch: 'Mumbai HQ',
      },
    });

    managerUser = await prisma.user.create({
      data: {
        email: `mgr-${runId}@test.dev`,
        passwordHash: hash,
        fullName: 'Maya Manager',
        role: 'MANAGER',
        organizationId: testOrg.id,
        employeeId: managerEmp.id,
      },
    });

    emp1 = await prisma.employee.create({
      data: {
        organizationId: testOrg.id,
        employeeCode: `E1-${runId}`.slice(0, 20),
        firstName: 'Aarav',
        lastName: 'One',
        email: `emp1-${runId}@test.dev`,
        hireDate: new Date('2024-06-01T00:00:00Z'),
        status: 'ACTIVE',
        departmentId: dept.id,
        jobId: job.id,
        managerId: managerEmp.id,
        workingScheduleId: schedule.id,
        panNumber: 'PQRST5678L',
        workBranch: 'Pune',
      },
    });

    emp1User = await prisma.user.create({
      data: {
        email: `emp1-${runId}@test.dev`,
        passwordHash: hash,
        fullName: 'Aarav One',
        role: 'EMPLOYEE',
        organizationId: testOrg.id,
        employeeId: emp1.id,
      },
    });

    emp2 = await prisma.employee.create({
      data: {
        organizationId: testOrg.id,
        employeeCode: `E2-${runId}`.slice(0, 20),
        firstName: 'Neha',
        lastName: 'Two',
        email: `emp2-${runId}@test.dev`,
        hireDate: new Date('2025-02-01T00:00:00Z'),
        status: 'ACTIVE',
        departmentId: dept.id,
        jobId: job.id,
        managerId: emp1.id,
        workingScheduleId: schedule.id,
      },
    });

    emp2User = await prisma.user.create({
      data: {
        email: `emp2-${runId}@test.dev`,
        passwordHash: hash,
        fullName: 'Neha Two',
        role: 'EMPLOYEE',
        organizationId: testOrg.id,
        employeeId: emp2.id,
      },
    });

    // Active contract for emp1 for payroll verification
    await prisma.contract.create({
      data: {
        reference: `CON-${String(runId).slice(-8)}-1`,
        employeeId: emp1.id,
        salaryStructureId: salaryStructure.id,
        workingScheduleId: schedule.id,
        contractType: 'FULL_TIME',
        wage: 88000,
        startDate: new Date('2024-06-01T00:00:00Z'),
        status: 'ACTIVE',
      },
    });

    adminAgent = request.agent(app);
    managerAgent = request.agent(app);
    emp1Agent = request.agent(app);
    emp2Agent = request.agent(app);

    for (const [ag, email] of [
      [adminAgent, adminUser.email],
      [managerAgent, managerUser.email],
      [emp1Agent, emp1User.email],
      [emp2Agent, emp2User.email],
    ]) {
      const loginRes = await ag.post('/api/v1/auth/login').send({ email, password: 'TestPass@123' });
      expect(loginRes.status).toBe(200);
    }
  });

  afterAll(async () => {
    for (const p of createdDiskPaths) {
      await fs.unlink(p).catch(() => {});
    }
    if (!testOrg?.id) return;
    try {
      const empIds = [managerEmp?.id, emp1?.id, emp2?.id].filter(Boolean);
      const userIds = [adminUser?.id, managerUser?.id, emp1User?.id, emp2User?.id].filter(Boolean);
      const payrunIds = (
        await prisma.payrun.findMany({
          where: {
            OR: [
              ...(salaryStructure?.id ? [{ structureId: salaryStructure.id }] : []),
              ...(userIds.length ? [{ createdBy: { in: userIds } }] : []),
            ],
          },
          select: { id: true },
        })
      ).map((p) => p.id);

      if (payrunIds.length) {
        const slipIds = (await prisma.payslip.findMany({ where: { payrunId: { in: payrunIds } }, select: { id: true } })).map((s) => s.id);
        await prisma.payrollWarning.deleteMany({ where: { payrunId: { in: payrunIds } } });
        if (slipIds.length) {
          await prisma.payslipLine.deleteMany({ where: { payslipId: { in: slipIds } } });
          await prisma.payslip.deleteMany({ where: { id: { in: slipIds } } });
        }
        await prisma.payrunEmployee.deleteMany({ where: { payrunId: { in: payrunIds } } });
        await prisma.payrun.deleteMany({ where: { id: { in: payrunIds } } });
      }
      await prisma.policyAcknowledgement.deleteMany({ where: { employeeId: { in: empIds } } });
      await prisma.companyPolicy.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.performanceReviewAssignment.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.performanceTemplate.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.employeeReference.deleteMany({ where: { employeeId: { in: empIds } } });
      await prisma.employeeDocument.deleteMany({ where: { employeeId: { in: empIds } } });
      await prisma.attendanceAutomationLog.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.attendance.deleteMany({ where: { employeeId: { in: empIds } } });
      await prisma.holiday.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.contract.deleteMany({ where: { employeeId: { in: empIds } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.employee.deleteMany({ where: { id: { in: empIds } } });
      if (salaryStructure?.id) await prisma.salaryStructure.delete({ where: { id: salaryStructure.id } }).catch(() => {});
      await prisma.workingSchedule.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.department.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.job.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.organizationSetting.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.organizationModule.deleteMany({ where: { organizationId: testOrg.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });
    } catch (err) {
      console.error('Cleanup error:', err);
    }
  });

  it('1. Unit: overtime calculator respects multiplier/fixed/disabled & prevents duplicate OT_PAY', () => {
    const baseRes = {
      ok: true,
      gross: 88000,
      deductions: 0,
      net: 88000,
      lines: [
        { code: 'BASIC', name: 'Basic', category: 'EARNING', sequence: 10, amount: 88000 },
        { code: 'GROSS', name: 'Gross', category: 'GROSS', sequence: 50, amount: 88000 },
        { code: 'NET', name: 'Net', category: 'NET', sequence: 90, amount: 88000 },
      ],
    };

    // Hourly base = 88000 / (8 * 22) = 500. 4 hrs OT * 1.5x = 3000
    const enabled = applyOvertimePayToResult({
      result: baseRes,
      rules: [],
      inputs: { wage: 88000, overtime_hours: 4 },
      hrmsSettings: { overtimePayEnabled: true, overtimeRateType: 'MULTIPLIER', overtimeMultiplier: 1.5, overtimeStandardDailyHours: 8, overtimeStandardMonthlyDays: 22 },
    });
    expect(enabled.gross).toBe(91000);
    expect(enabled.net).toBe(91000);
    expect(enabled.lines.find((l) => l.code === 'OT_PAY')?.amount).toBe(3000);

    // Prevent duplicate OT_PAY if re-applied
    const deduped = applyOvertimePayToResult({
      result: enabled,
      rules: [],
      inputs: { wage: 88000, overtime_hours: 4 },
      hrmsSettings: { overtimePayEnabled: true, overtimeMultiplier: 1.5 },
    });
    expect(deduped.lines.filter((l) => l.code === 'OT_PAY').length).toBe(1);
    expect(deduped.gross).toBe(91000);

    // Disabled -> untouched
    const disabled = applyOvertimePayToResult({
      result: baseRes,
      rules: [],
      inputs: { wage: 88000, overtime_hours: 4 },
      hrmsSettings: { overtimePayEnabled: false },
    });
    expect(disabled.gross).toBe(88000);
    expect(disabled.lines.find((l) => l.code === 'OT_PAY')).toBeUndefined();
  });

  it('2. E2E Overtime Setting & Historical Payroll Immutability', async () => {
    // Log manual attendance with 4 hours overtime (09:00 to 22:00 = 13h - 1h break = 12h worked -> 4h OT)
    const attRes = await adminAgent.post('/api/v1/attendance').send({
      employee_id: emp1.id,
      attendance_date: '2026-10-05',
      check_in: '2026-10-05T09:00:00+05:30',
      check_out: '2026-10-05T22:00:00+05:30',
      status: 'PRESENT',
      work_location: 'OFFICE',
      overtime_approved: true,
    });
    expect(attRes.status).toBe(201);
    expect(Number(attRes.body.data.overtime_hours)).toBeGreaterThanOrEqual(4);

    // Enable overtime pay in org HRMS settings
    const s1 = await adminAgent.put('/api/v1/organizations/current/hrms-settings').send({
      overtimePayEnabled: true,
      overtimeRateType: 'FIXED_HOURLY',
      overtimeFixedHourlyRate: 500,
    });
    expect(s1.status).toBe(200);

    // Run & Validate payrun with Overtime enabled -> historical record should preserve 2000 OT pay
    const createPayrun1 = await adminAgent.post('/api/v1/payruns').send({
      name: `Oct OT Enabled ${runId}`,
      structure_id: salaryStructure.id,
      period_start: '2026-10-01',
      period_end: '2026-10-31',
      employee_ids: [emp1.id],
    });
    expect(createPayrun1.status).toBe(201);
    const pr1Id = createPayrun1.body.data.id;

    const comp1 = await adminAgent
      .post(`/api/v1/payruns/${pr1Id}/status-changes`)
      .send({ action: 'COMPUTE' });
    expect(comp1.status).toBe(200);

    const val1 = await adminAgent
      .post(`/api/v1/payruns/${pr1Id}/status-changes`)
      .send({ action: 'VALIDATE' });
    expect(val1.status).toBe(200);

    const slips1 = await prisma.payslip.findMany({
      where: { payrunId: pr1Id, employeeId: emp1.id },
      include: { lines: true },
    });
    expect(slips1.length).toBe(1);
    const otLine1 = slips1[0].lines.find((l) => l.code === 'OT_PAY');
    expect(Number(otLine1?.amount)).toBe(2000);
    const originalNet = Number(slips1[0].netSalary);

    // Also add 4h OT attendance in Dec 2026 so disabled-payrun tests its own period
    const attDecRes = await adminAgent.post('/api/v1/attendance').send({
      employee_id: emp1.id,
      attendance_date: '2026-12-07',
      check_in: '2026-12-07T09:00:00+05:30',
      check_out: '2026-12-07T22:00:00+05:30',
      status: 'PRESENT',
      work_location: 'OFFICE',
      overtime_approved: true,
    });
    expect(attDecRes.status).toBe(201);

    // Now DISABLE Overtime Pay at organization level
    const s2 = await adminAgent.put('/api/v1/organizations/current/hrms-settings').send({
      overtimePayEnabled: false,
    });
    expect(s2.status).toBe(200);

    // Historical payslip must NOT have changed!
    const slipAfterToggle = await prisma.payslip.findUnique({ where: { id: slips1[0].id } });
    expect(Number(slipAfterToggle.netSalary)).toBe(originalNet);

    // New payrun with Overtime Pay disabled must NOT pay OT, while overtime hours stay recorded on attendance
    const createPayrun2 = await adminAgent.post('/api/v1/payruns').send({
      name: `Dec OT Disabled ${runId}`,
      structure_id: salaryStructure.id,
      period_start: '2026-12-01',
      period_end: '2026-12-31',
      employee_ids: [emp1.id],
    });
    expect(createPayrun2.status).toBe(201);
    const pr2Id = createPayrun2.body.data.id;
    const comp2 = await adminAgent
      .post(`/api/v1/payruns/${pr2Id}/status-changes`)
      .send({ action: 'COMPUTE' });
    expect(comp2.status).toBe(200);
    const slips2 = await prisma.payslip.findMany({
      where: { payrunId: pr2Id, employeeId: emp1.id },
      include: { lines: true },
    });
    expect(slips2[0].lines.find((l) => l.code === 'OT_PAY')).toBeUndefined();
    const attAfter = await prisma.attendance.findUnique({ where: { id: attDecRes.body.data.id } });
    expect(Number(attAfter.overtimeHours)).toBe(4);
  });

  it('3. Work Location (WFH/WFO/CLIENT/OTHER), Report Filtering & Manager Audit Trail', async () => {
    const chk = await emp1Agent.post('/api/v1/attendance/check-in').send({
      work_location: 'HOME',
      work_location_note: 'Working remotely from Pune',
    });
    expect(chk.status).toBe(201);
    const attId = chk.body.data.id;

    // Direct Manager modifies work location -> should succeed and create audit trail
    const patchRes = await managerAgent.patch(`/api/v1/attendance/${attId}`).send({
      work_location: 'CLIENT',
      work_location_note: 'Visited Acme client office',
      note: 'Updated location per client schedule',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.work_location).toBe('CLIENT');
    expect(patchRes.body.data.is_manual_override).toBe(true);

    const audits = await prisma.auditLog.findMany({
      where: { entity: 'attendance', entityId: attId },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);

    const repRes = await adminAgent.get('/api/v1/attendance/reports?period_type=daily&work_location=CLIENT');
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.totals.location_breakdown.CLIENT).toBeGreaterThanOrEqual(1);
  });

  it('4. Automatic Attendance: idempotent, respects holidays, never overwrites manual entries', async () => {
    await adminAgent.put('/api/v1/organizations/current/hrms-settings').send({
      automaticAttendanceEnabled: true,
      automaticAttendanceDefaultLocation: 'OFFICE',
    });

    // Pick a Monday in Nov 2026: 2026-11-02 (Mon) -> normal working day, 2026-11-03 (Tue) -> Public Holiday
    await prisma.holiday.create({
      data: {
        organizationId: testOrg.id,
        name: 'Test Holiday',
        holidayDate: new Date('2026-11-03T00:00:00Z'),
        isOptional: false,
      },
    });

    // Manual override on emp1 for 2026-11-02 with HOME
    await adminAgent.post('/api/v1/attendance').send({
      employee_id: emp1.id,
      attendance_date: '2026-11-02',
      check_in: '2026-11-02T10:00:00+05:30',
      check_out: '2026-11-02T18:00:00+05:30',
      status: 'LATE',
      work_location: 'HOME',
    });

    const run1 = await adminAgent.post('/api/v1/attendance/auto-run').send({ date: '2026-11-02' });
    expect(run1.status).toBe(200);
    expect(run1.body.data.marked_count).toBe(2); // managerEmp and emp2; emp1 skipped (manual entry kept)

    // Verify emp1 manual record untouched
    const emp1Att = await prisma.attendance.findUnique({
      where: { employeeId_attendanceDate: { employeeId: emp1.id, attendanceDate: new Date('2026-11-02T00:00:00Z') } },
    });
    expect(emp1Att.status).toBe('LATE');
    expect(emp1Att.workLocation).toBe('HOME');
    expect(emp1Att.isManualOverride).toBe(true);

    // Verify second run on same day marks 0 (runs once per employee per date)
    const run2 = await adminAgent.post('/api/v1/attendance/auto-run').send({ date: '2026-11-02' });
    expect(run2.status).toBe(200);
    expect(run2.body.data.marked_count).toBe(0);

    // Holiday run -> 0 marked
    const runHoliday = await adminAgent.post('/api/v1/attendance/auto-run').send({ date: '2026-11-03' });
    expect(runHoliday.status).toBe(200);
    expect(runHoliday.body.data.marked_count).toBe(0);
  });

  it('5. Employee Documents RBAC, Confidentiality & Versioning', async () => {
    const publicPdf = await adminAgent
      .post('/api/v1/documents')
      .field('employee_id', emp1.id)
      .field('category', 'EMPLOYMENT_CONTRACT')
      .field('title', 'Employment Contract')
      .field('is_confidential', 'false')
      .field('employee_visible', 'true')
      .attach('file', Buffer.from('%PDF-1.4\nContract v1\n%%EOF'), 'contract_v1.pdf');
    expect(publicPdf.status).toBe(201);
    const pubDocId = publicPdf.body.data.id;

    // Upload confidential HR-only doc
    const confDoc = await adminAgent
      .post('/api/v1/documents')
      .field('employee_id', emp1.id)
      .field('category', 'OTHER')
      .field('title', 'Internal HR Review')
      .field('is_confidential', 'true')
      .field('employee_visible', 'false')
      .attach('file', Buffer.from('%PDF-1.4\nConfidential\n%%EOF'), 'secret.pdf');
    expect(confDoc.status).toBe(201);
    const confDocId = confDoc.body.data.id;

    // Replace version v2 on public doc
    const ver2 = await adminAgent
      .post(`/api/v1/documents/${pubDocId}/versions`)
      .field('notes', 'Updated compensation annexure')
      .attach('file', Buffer.from('%PDF-1.4\nContract v2\n%%EOF'), 'contract_v2.pdf');
    expect(ver2.status).toBe(201);
    expect(ver2.body.data.current_version).toBe(2);

    // Track created files for cleanup
    const allVersions = await prisma.employeeDocumentVersion.findMany({ where: { documentId: { in: [pubDocId, confDocId] } } });
    for (const v of allVersions) {
      createdDiskPaths.push(path.resolve(process.cwd(), 'storage', 'documents', v.storagePath));
    }

    // emp1 can download own visible doc, blocked from confidential & emp2 blocked from emp1's doc
    const dl1 = await emp1Agent.get(`/api/v1/documents/${pubDocId}/download`);
    expect(dl1.status).toBe(200);

    const dlConf = await emp1Agent.get(`/api/v1/documents/${confDocId}/download`);
    expect(dlConf.status).toBe(403);

    const dlOther = await emp2Agent.get(`/api/v1/documents/${pubDocId}/download`);
    expect(dlOther.status).toBe(403);
  });

  it('6. Employee References RBAC & Soft Archival', async () => {
    const createRef = await adminAgent.post('/api/v1/references').send({
      employee_id: emp1.id,
      reference_name: 'Vikram Senior',
      relationship: 'Former Lead',
      company_name: 'Previous Co',
      reference_type: 'PREVIOUS_EMPLOYER',
    });
    expect(createRef.status).toBe(201);
    const refId = createRef.body.data.id;

    // Employee blocked from accessing HR references
    const empRead = await emp1Agent.get(`/api/v1/references?employee_id=${emp1.id}`);
    expect(empRead.status).toBe(403);

    // Archive retains record in DB
    const archRes = await adminAgent.patch(`/api/v1/references/${refId}/archive`).send({ is_archived: true });
    expect(archRes.status).toBe(200);
    expect(archRes.body.data.is_archived).toBe(true);
  });

  it('7. Hierarchy Circular Reporting Guard & Years of Service', async () => {
    // managerEmp -> emp1 -> emp2; setting managerEmp.managerId = emp2 creates cycle
    const cycleRes = await adminAgent.patch(`/api/v1/employees/${managerEmp.id}`).send({
      manager_id: emp2.id,
    });
    expect(cycleRes.status).toBe(400);

    const treeRes = await adminAgent.get('/api/v1/employees/hierarchy');
    expect(treeRes.status).toBe(200);
    expect(treeRes.body.data.roots.length).toBeGreaterThanOrEqual(1);

    const dur = calculateServiceDuration('2022-01-01', '2025-04-01', 'TERMINATED');
    expect(dur.years).toBe(3);
    expect(dur.months).toBe(3);
    expect(dur.label).toBe('3 Years 3 Months');
  });

  it('8. Payslip Self-Service: Published-Only, Own-Only & Feature Toggle', async () => {
    // emp1 has 1 VALIDATED payslip (Oct enabled) and 1 DRAFT payslip (Oct disabled)
    await adminAgent.put('/api/v1/organizations/current/hrms-settings').send({
      employeePayslipDownloadEnabled: true,
    });

    const myList = await emp1Agent.get('/api/v1/me/payslips');
    expect(myList.status).toBe(200);
    // Only VALIDATED/PAID payslips returned (never DRAFT)
    expect(myList.body.data.length).toBe(1);
    expect(myList.body.data[0].status).toBe('VALIDATED');

    const myPdf = await emp1Agent.get(`/api/v1/me/payslips/${myList.body.data[0].id}/pdf`);
    expect(myPdf.status).toBe(200);

    // emp2 cannot access emp1's payslip
    const crossPdf = await emp2Agent.get(`/api/v1/me/payslips/${myList.body.data[0].id}/pdf`);
    expect(crossPdf.status).toBe(403);

    // Disable payslip download setting -> 403
    await adminAgent.put('/api/v1/organizations/current/hrms-settings').send({
      employeePayslipDownloadEnabled: false,
    });
    const blockedPdf = await emp1Agent.get(`/api/v1/me/payslips/${myList.body.data[0].id}/pdf`);
    expect(blockedPdf.status).toBe(403);
  });

  it('9. Performance Review & Company Policy Multi-Version Acknowledgement', async () => {
    // Performance Review Flow
    const tpl = await adminAgent.post('/api/v1/performance/templates').send({
      name: `Annual Review ${runId}`,
      review_cycle: 'ANNUAL',
      rating_scale_max: 5,
    });
    expect(tpl.status).toBe(201);

    const assign = await adminAgent.post('/api/v1/performance/assignments').send({
      template_id: tpl.body.data.id,
      employee_ids: [emp1.id],
      reviewer_id: managerEmp.id,
      review_period_label: 'FY 2026',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      due_date: '2026-12-20',
    });
    expect(assign.status).toBe(201);
    const assignmentId = assign.body.data[0].id;

    const selfSave = await emp1Agent.put(`/api/v1/performance/assignments/${assignmentId}/self`).send({
      submit: true,
      self_rating: 4,
      self_achievements: 'Shipped HRMS upgrade',
      responses: [{ question_id: 'q1', answer_text: 'Shipped HRMS' }],
    });
    expect(selfSave.status).toBe(200);
    expect(selfSave.body.data.status).toBe('SUBMITTED');

    const mgrEval = await managerAgent.put(`/api/v1/performance/assignments/${assignmentId}/manager`).send({
      finalize: true,
      manager_rating: 4.5,
      manager_comments: 'Strong execution',
    });
    expect(mgrEval.status).toBe(200);
    expect(mgrEval.body.data.status).toBe('FINALIZED');

    // Policy v1 -> emp1 acknowledges -> update to v2 -> historical ack on v1 retained & v2 pending
    const pol = await adminAgent.post('/api/v1/policies').send({
      title: `WFH Policy ${runId}`,
      category: 'WFH_POLICY',
      content: '<p>Version 1 rules</p>',
      status: 'PUBLISHED',
      requires_acknowledgement: true,
    });
    expect(pol.status).toBe(201);
    const polId = pol.body.data.id;

    const ack1 = await emp1Agent.post(`/api/v1/policies/${polId}/acknowledge`).send({});
    expect(ack1.status).toBe(201);

    const updPol = await adminAgent.put(`/api/v1/policies/${polId}`).send({
      title: `WFH Policy ${runId}`,
      category: 'WFH_POLICY',
      content: '<p>Version 2 rules updated</p>',
      status: 'PUBLISHED',
      requires_acknowledgement: true,
      change_summary: 'Updated remote stipend rule',
    });
    expect(updPol.status).toBe(200);
    expect(updPol.body.data.current_version).toBe(2);

    const ackReport = await adminAgent.get(`/api/v1/policies/${polId}/acknowledgements`);
    expect(ackReport.status).toBe(200);
    expect(ackReport.body.data.acknowledgements.length).toBe(1);
    expect(ackReport.body.data.acknowledgements[0].version_number).toBe(1);
    expect(ackReport.body.data.pending_employees.length).toBe(3); // v2 not yet acknowledged
  });

  it('10. HRMS Dashboard Overview matches actual DB counts', async () => {
    const ov = await adminAgent.get('/api/v1/dashboard/hrms-overview');
    expect(ov.status).toBe(200);
    expect(ov.body.data.kpis.total_employees).toBe(3);
    expect(ov.body.data.kpis.active_employees).toBe(3);
    expect(ov.body.data.charts.by_department[0].count).toBe(3);
  });
});
