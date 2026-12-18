import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';

const prisma = new PrismaClient();

const toPublicUser = (user) => ({
  id: user.id,
  email: user.email,
  full_name: user.fullName,
  role: user.role,
  is_active: user.isActive,
  employee_id: user.employeeId || null,
  created_at: user.createdAt,
  updated_at: user.updatedAt,
});

export async function listUsers({ role, is_active, search, page = 1, limit = 20, actorOrgId = null } = {}) {
  const where = {};
  if (actorOrgId) {
    where.organizationId = actorOrgId;
  }

  if (role && role !== 'ALL' && role !== 'all') {
    where.role = role;
  }

  if (typeof is_active === 'boolean') {
    where.isActive = is_active;
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { email: { contains: q, mode: 'insensitive' } },
      { fullName: { contains: q, mode: 'insensitive' } },
      { employee: { employeeCode: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [total, users, roleGroups, activeCount, totalAll] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
          },
        },
      },
    }),
    prisma.user.groupBy({
      by: ['role'],
      ...(actorOrgId ? { where: { organizationId: actorOrgId } } : {}),
      _count: { role: true },
    }),
    prisma.user.count({ where: { isActive: true, ...(actorOrgId ? { organizationId: actorOrgId } : {}) } }),
    prisma.user.count({ ...(actorOrgId ? { where: { organizationId: actorOrgId } } : {}) }),
  ]);

  const roleCounts = {};
  roleGroups.forEach((g) => {
    if (g.role) {
      roleCounts[g.role] = g._count.role;
    }
  });

  const items = users.map((u) => ({
    ...toPublicUser(u),
    employee_code: u.employee?.employeeCode || null,
  }));

  return {
    items,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum) || 1,
    },
    meta: {
      roleCounts,
      activeCount,
      totalAll,
    },
  };
}

export async function createUser({ email, password, full_name, role, employee_id }, actorId, actorOrgId = null) {
  if (actorOrgId && role === 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Organisation admins cannot assign platform ADMIN role');
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'DUPLICATE', 'Email already in use');
  }

  let targetEmployeeId = employee_id || null;

  if (targetEmployeeId) {
    const employee = await prisma.employee.findUnique({ where: { id: targetEmployeeId } });
    if (!employee || (actorOrgId && employee.organizationId !== actorOrgId)) {
      throw new AppError(404, 'NOT_FOUND', 'Employee not found');
    }
    const alreadyLinked = await prisma.user.findUnique({ where: { employeeId: targetEmployeeId } });
    if (alreadyLinked) {
      throw new AppError(409, 'DUPLICATE', 'Employee is already linked to another user');
    }
  } else if (role === 'EMPLOYEE') {
    // Check if an employee exists with this email in the same organisation
    let emp = await prisma.employee.findFirst({
      where: {
        email,
        ...(actorOrgId ? { organizationId: actorOrgId } : {}),
      },
    });
    if (!emp) {
      const nameParts = (full_name || 'Employee').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Employee';
      const lastName = nameParts.slice(1).join(' ') || 'User';
      const count = await prisma.employee.count({
        where: actorOrgId ? { organizationId: actorOrgId } : {},
      });
      let code = `EMP-${String(count + 1).padStart(3, '0')}`;
      const existsCode = await prisma.employee.findFirst({
        where: {
          employeeCode: code,
          ...(actorOrgId ? { organizationId: actorOrgId } : {}),
        },
      });
      if (existsCode) {
        code = `EMP-${Date.now().toString().slice(-4)}`;
      }
      emp = await prisma.employee.create({
        data: {
          ...(actorOrgId ? { organizationId: actorOrgId } : {}),
          employeeCode: code,
          firstName,
          lastName,
          email,
          hireDate: new Date(),
          status: 'ACTIVE',
        },
      });
    }
    targetEmployeeId = emp.id;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: full_name,
      role,
      employeeId: targetEmployeeId,
      ...(actorOrgId ? { organizationId: actorOrgId } : {}),
    },
  });

  if (actorOrgId || user.organizationId) {
    const resolvedOrgId = actorOrgId || user.organizationId;
    await prisma.userOrganization.upsert({
      where: { userId_organizationId: { userId: user.id, organizationId: resolvedOrgId } },
      update: { role, employeeId: targetEmployeeId, isActive: true },
      create: {
        userId: user.id,
        organizationId: resolvedOrgId,
        role,
        employeeId: targetEmployeeId,
        isDefault: true,
        isActive: true,
      },
    });
  }

  // Never log credentials - role/email/name context only.
  await writeAudit(prisma, {
    actorId,
    action: 'USER_CREATED',
    entity: 'user',
    entityId: user.id,
    payload: {
      email: user.email,
      full_name: user.fullName,
      role: user.role,
      employee_id: employee_id || null,
    },
  });

  return toPublicUser(user);
}

export async function updateUser(id, { full_name, role, is_active, employee_id }, actorId, actorOrgId = null) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  if (actorOrgId && user.organizationId !== actorOrgId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage users within your own organisation');
  }
  if (actorOrgId && role === 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Organisation admins cannot assign platform ADMIN role');
  }

  const data = {};
  if (full_name !== undefined) data.fullName = full_name;
  if (role !== undefined) data.role = role;
  if (is_active !== undefined) data.isActive = is_active;

  if (employee_id !== undefined) {
    if (employee_id !== null) {
      const employee = await prisma.employee.findUnique({ where: { id: employee_id } });
      if (!employee || (actorOrgId && employee.organizationId !== actorOrgId)) {
        throw new AppError(404, 'NOT_FOUND', 'Employee not found');
      }
      const alreadyLinked = await prisma.user.findFirst({
        where: { employeeId: employee_id, id: { not: id } },
      });
      if (alreadyLinked) {
        throw new AppError(409, 'DUPLICATE', 'Employee is already linked to another user');
      }
    }
    data.employeeId = employee_id;
  }

  const updated = await prisma.user.update({
    where: { id },
    data,
  });

  const membershipOrgId = actorOrgId || updated.organizationId;
  if (membershipOrgId) {
    await prisma.userOrganization.updateMany({
      where: { userId: id, organizationId: membershipOrgId },
      data: {
        ...(role !== undefined ? { role } : {}),
        ...(is_active !== undefined ? { isActive: is_active } : {}),
        ...(employee_id !== undefined ? { employeeId: employee_id } : {}),
      },
    });
  }

  await writeAudit(prisma, {
    actorId,
    action: data.role !== undefined && data.role !== user.role ? 'USER_ROLE_CHANGED' : 'USER_UPDATED',
    entity: 'user',
    entityId: id,
    payload: {
      email: updated.email,
      full_name: updated.fullName,
      fields: Object.keys(data),
      ...(data.role !== undefined && data.role !== user.role ? { from: user.role, to: data.role } : {}),
      ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
    },
  });

  return toPublicUser(updated);
}

export async function resetPassword(id, newPassword, actorId, actorOrgId = null) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  if (actorOrgId && user.organizationId !== actorOrgId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage users within your own organisation');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id },
    data: { passwordHash },
  });

  // Never log the new password.
  await writeAudit(prisma, {
    actorId,
    action: 'USER_PASSWORD_RESET',
    entity: 'user',
    entityId: id,
    payload: { email: user.email, full_name: user.fullName },
  });

  return { success: true };
}
