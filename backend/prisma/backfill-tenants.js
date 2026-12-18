import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function runTenantBackfill() {
  let defaultOrg = await prisma.organization.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  if (!defaultOrg) {
    defaultOrg = await prisma.organization.create({
      data: {
        name: 'Paypeople Default Organization',
        code: 'DEFAULT',
        slug: 'paypeople-default',
      },
    });
  }

  const orgId = defaultOrg.id;

  // 1. Backfill core tenant-scoped records with NULL organization_id
  await Promise.all([
    prisma.user.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.department.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.job.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.employee.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.workingSchedule.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.timeOffType.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.salaryStructure.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.payrun.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.leavePolicy.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.leaveLedger.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
    prisma.holiday.updateMany({ where: { organizationId: null }, data: { organizationId: orgId } }),
  ]);

  // 2. Backfill Contract, Attendance, TimeOffAllocation, TimeOffRequest, Payslip from Employee/Payrun organizationId
  const employees = await prisma.employee.findMany({
    select: { id: true, organizationId: true },
  });

  const empOrgMap = new Map();
  for (const emp of employees) {
    const resolvedOrg = emp.organizationId || orgId;
    empOrgMap.set(emp.id, resolvedOrg);
  }

  // Group employeeIds by organizationId to perform bulk updates cleanly
  const orgToEmployees = new Map();
  for (const [empId, eOrg] of empOrgMap.entries()) {
    if (!orgToEmployees.has(eOrg)) orgToEmployees.set(eOrg, []);
    orgToEmployees.get(eOrg).push(empId);
  }

  for (const [eOrg, empIds] of orgToEmployees.entries()) {
    await Promise.all([
      prisma.contract.updateMany({
        where: { employeeId: { in: empIds }, organizationId: null },
        data: { organizationId: eOrg },
      }),
      prisma.attendance.updateMany({
        where: { employeeId: { in: empIds }, organizationId: null },
        data: { organizationId: eOrg },
      }),
      prisma.timeOffAllocation.updateMany({
        where: { employeeId: { in: empIds }, organizationId: null },
        data: { organizationId: eOrg },
      }),
      prisma.timeOffRequest.updateMany({
        where: { employeeId: { in: empIds }, organizationId: null },
        data: { organizationId: eOrg },
      }),
      prisma.payslip.updateMany({
        where: { employeeId: { in: empIds }, organizationId: null },
        data: { organizationId: eOrg },
      }),
    ]);
  }

  // Catch any remaining orphan audit logs without organizationId -> assign actor's org or defaultOrg
  await prisma.auditLog.updateMany({
    where: { organizationId: null },
    data: { organizationId: orgId },
  });

  // 3. Backfill UserOrganization memberships for all existing users
  const users = await prisma.user.findMany({
    select: { id: true, role: true, organizationId: true, employeeId: true, isActive: true },
  });

  for (const u of users) {
    const userOrgId = u.organizationId || orgId;
    await prisma.userOrganization.upsert({
      where: {
        userId_organizationId: {
          userId: u.id,
          organizationId: userOrgId,
        },
      },
      update: {},
      create: {
        userId: u.id,
        organizationId: userOrgId,
        role: u.role,
        employeeId: u.employeeId,
        isDefault: true,
        isActive: u.isActive,
      },
    });
  }

  console.log(`Tenant backfill complete. Default Org: ${defaultOrg.name} (${defaultOrg.id}), users synced: ${users.length}`);
}

if (process.argv[1]?.includes('backfill-tenants')) {
  runTenantBackfill()
    .catch((err) => {
      console.error('Tenant backfill error:', err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
