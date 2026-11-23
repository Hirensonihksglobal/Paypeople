import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors.js';

const prisma = new PrismaClient();

const formatAuthResponse = (user) => ({
  user: {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    role: user.role,
    employee_id: user.employeeId || null,
    organization_id: user.organizationId || null,
    theme_color: user.themeColor || null,
  },
  organization: user.organization
    ? {
        id: user.organization.id,
        name: user.organization.name,
        code: user.organization.code,
        slug: user.organization.slug,
        currency: user.organization.currency,
        timezone: user.organization.timezone,
        dateFormat: user.organization.dateFormat,
        timeFormat: user.organization.timeFormat,
        modules: user.organization.modules || [],
        settings: user.organization.settings || [],
      }
    : null,
  employee: user.employee
    ? {
        id: user.employee.id,
        employee_code: user.employee.employeeCode,
        department_id: user.employee.departmentId,
        job_id: user.employee.jobId,
      }
    : null,
});

async function ensureEmployeeLink(user) {
  if (!user.organizationId) {
    const defaultOrg = await prisma.organization.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      include: {
        modules: true,
        settings: true,
      },
    });
    if (defaultOrg) {
      await prisma.user.update({
        where: { id: user.id },
        data: { organizationId: defaultOrg.id },
      });
      user.organizationId = defaultOrg.id;
      user.organization = defaultOrg;
    }
  }

  if (user.role === 'EMPLOYEE' && !user.employeeId) {
    let emp = await prisma.employee.findUnique({ where: { email: user.email } });
    if (!emp) {
      const nameParts = (user.fullName || 'Employee').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Employee';
      const lastName = nameParts.slice(1).join(' ') || 'User';
      const count = await prisma.employee.count();
      let code = `EMP-${String(count + 1).padStart(3, '0')}`;
      const existsCode = await prisma.employee.findUnique({ where: { employeeCode: code } });
      if (existsCode) {
        code = `EMP-${Date.now().toString().slice(-4)}`;
      }
      emp = await prisma.employee.create({
        data: {
          organizationId: user.organizationId || null,
          employeeCode: code,
          firstName,
          lastName,
          email: user.email,
          hireDate: user.createdAt || new Date(),
          status: 'ACTIVE',
        },
      });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { employeeId: emp.id },
    });
    user.employeeId = emp.id;
    user.employee = {
      id: emp.id,
      employeeCode: emp.employeeCode,
      departmentId: emp.departmentId,
      jobId: emp.jobId,
    };
  }
}

export async function login(email, password) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      organization: {
        include: {
          modules: true,
          settings: true,
        },
      },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          departmentId: true,
          jobId: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  await ensureEmployeeLink(user);

  return formatAuthResponse(user);
}

export async function me(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      organization: {
        include: {
          modules: true,
          settings: true,
        },
      },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          departmentId: true,
          jobId: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, 'SESSION_INVALID', 'Session expired or user account inactive');
  }

  await ensureEmployeeLink(user);

  return formatAuthResponse(user);
}

export async function changePassword(userId, currentPassword, newPassword) {
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User record not found');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'The current password you entered is incorrect');
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newHash },
  });

  return { success: true, message: 'Password updated successfully' };
}

export async function updateProfile(userId, { fullName }) {
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      fullName: fullName?.trim(),
    },
    include: {
      organization: {
        include: {
          modules: true,
          settings: true,
        },
      },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          departmentId: true,
          jobId: true,
        },
      },
    },
  });

  if (updatedUser.employeeId && fullName) {
    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] || 'Employee';
    const lastName = parts.slice(1).join(' ') || '';
    await prisma.employee.update({
      where: { id: updatedUser.employeeId },
      data: { firstName, lastName },
    });
  }

  return formatAuthResponse(updatedUser);
}

export async function updateTheme(userId, themeColor) {
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  // Validate HEX color if provided (null means reset to default)
  if (themeColor !== null && themeColor !== undefined) {
    const isValidHex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(themeColor);
    if (!isValidHex) {
      throw new AppError(400, 'INVALID_THEME_COLOR', 'Theme color must be a valid HEX color code (e.g. #7C3AED)');
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { themeColor: themeColor || null },
    select: {
      id: true,
      email: true,
      fullName: true,
      themeColor: true,
    },
  });

  return {
    success: true,
    message: 'Theme color updated successfully',
    theme_color: updatedUser.themeColor,
  };
}

