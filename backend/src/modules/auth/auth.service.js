import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { MODULE_REGISTRY } from '../organizations/modules.registry.js';
import { getCache, setCache, delCache } from '../../shared/redis.js';

const orgInclude = {
  modules: true,
  settings: true,
};

const formatOrgSummary = (org) =>
  org
    ? {
        id: org.id,
        name: org.name,
        legal_name: org.legalName || null,
        code: org.code,
        slug: org.slug,
        logo_url: org.logoUrl || null,
        email: org.email || null,
        phone: org.phone || null,
        website: org.website || null,
        registered_address: org.registeredAddress || null,
        office_address: org.officeAddress || null,
        gstin: org.gstin || null,
        pan_number: org.panNumber || null,
        tan_number: org.tanNumber || null,
        cin_number: org.cinNumber || null,
        bank_name: org.bankName || null,
        bank_account_number: org.bankAccountNumber || null,
        bank_ifsc_code: org.bankIfscCode || null,
        bank_branch: org.bankBranch || null,
        currency: org.currency,
        timezone: org.timezone,
        dateFormat: org.dateFormat,
        timeFormat: org.timeFormat,
        weekStartDay: org.weekStartDay,
        financial_year_start_month: org.financialYearStartMonth ?? 4,
        working_days: org.workingDays || [1, 2, 3, 4, 5],
        weekly_off_days: org.weeklyOffDays || [0, 6],
        subscription_plan: org.subscriptionPlan || 'PRO',
        subscription_status: org.subscriptionStatus || 'ACTIVE',
        is_active: org.isActive !== false,
        modules: org.modules || [],
        settings: org.settings || [],
      }
    : null;

const formatAuthResponse = async (user, activeOrgId = null) => {
  const memberships = await prisma.userOrganization.findMany({
    where: { userId: user.id, isActive: true, organization: { isActive: true } },
    include: {
      organization: { include: orgInclude },
      employee: {
        select: { id: true, employeeCode: true, departmentId: true, jobId: true },
      },
    },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });

  const targetOrgId = activeOrgId || user.organizationId;
  const activeMembership =
    memberships.find((m) => m.organizationId === targetOrgId) || memberships[0] || null;

  const activeOrg = activeMembership?.organization || user.organization || null;
  const activeRole = activeMembership?.role || user.role;
  const activeEmployee = activeMembership?.employee || user.employee || null;

  return {
    user: {
      id: user.id,
      email: user.email,
      full_name: user.fullName,
      role: activeRole,
      employee_id: activeEmployee?.id || user.employeeId || null,
      organization_id: activeOrg?.id || user.organizationId || null,
      theme_color: user.themeColor || null,
    },
    organization: formatOrgSummary(activeOrg),
    employee: activeEmployee
      ? {
          id: activeEmployee.id,
          employee_code: activeEmployee.employeeCode,
          department_id: activeEmployee.departmentId,
          job_id: activeEmployee.jobId,
        }
      : null,
    organizations: memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      code: m.organization.code,
      logo_url: m.organization.logoUrl || null,
      role: m.role,
      employee_id: m.employeeId || null,
      is_default: m.isDefault,
    })),
  };
};

async function ensureEmployeeLink(user) {
  if (!user.organizationId) {
    const firstMembership = await prisma.userOrganization.findFirst({
      where: { userId: user.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    const fallbackOrgId = firstMembership?.organizationId || null;
    if (fallbackOrgId) {
      await prisma.user.update({
        where: { id: user.id },
        data: { organizationId: fallbackOrgId },
      });
      user.organizationId = fallbackOrgId;
    }
  }

  if (user.role === 'EMPLOYEE' && !user.employeeId && user.organizationId) {
    let emp = await prisma.employee.findFirst({
      where: { email: user.email, organizationId: user.organizationId },
    });
    if (!emp) {
      const nameParts = (user.fullName || 'Employee').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Employee';
      const lastName = nameParts.slice(1).join(' ') || 'User';
      const count = await prisma.employee.count({ where: { organizationId: user.organizationId } });
      let code = `EMP-${String(count + 1).padStart(3, '0')}`;
      const existsCode = await prisma.employee.findFirst({
        where: { employeeCode: code, organizationId: user.organizationId },
      });
      if (existsCode) {
        code = `EMP-${Date.now().toString().slice(-4)}`;
      }
      emp = await prisma.employee.create({
        data: {
          organizationId: user.organizationId,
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
    await prisma.userOrganization.updateMany({
      where: { userId: user.id, organizationId: user.organizationId },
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

export async function requestPasswordReset(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user || !user.isActive) {
    return {
      message: 'If an account exists for this email, a 6-digit verification code has been issued.',
    };
  }

  const code = String(crypto.randomInt(100000, 999999));
  await setCache(`pwdreset:${code}`, { userId: user.id, email: normalizedEmail }, 900);

  return {
    message: 'If an account exists for this email, a 6-digit verification code has been issued.',
    ...(process.env.NODE_ENV !== 'production' ? { dev_code: code } : {}),
  };
}

export async function resetPasswordWithCode(email, code, newPassword) {
  const normalizedEmail = email.trim().toLowerCase();
  const cached = await getCache(`pwdreset:${String(code).trim()}`);
  if (!cached || cached.email !== normalizedEmail) {
    throw new AppError(400, 'INVALID_CODE', 'Invalid or expired verification code.');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: cached.userId },
    data: { passwordHash },
  });
  await delCache(`pwdreset:${String(code).trim()}`);

  return { message: 'Password reset successfully. You can now sign in.' };
}

export async function registerOrganization({ organizationName, organizationCode, fullName, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existingUser) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const baseName = organizationName.trim();
  const rawCode = (organizationCode || baseName)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8) || 'ORG';
  let code = rawCode;
  if (await prisma.organization.findUnique({ where: { code } })) {
    code = `${rawCode.slice(0, 5)}${Math.floor(100 + Math.random() * 900)}`;
  }

  const baseSlug = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'org';
  let slug = baseSlug;
  if (await prisma.organization.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const { createdUser, orgId } = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: baseName,
        legalName: baseName,
        code,
        slug,
        email: normalizedEmail,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });

    await tx.organizationModule.createMany({
      data: MODULE_REGISTRY.map((mod) => ({
        organizationId: org.id,
        moduleId: mod.id,
        isEnabled: mod.defaultEnabled,
        isAvailable: true,
        settings: {},
      })),
    });

    const user = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: fullName.trim(),
        role: 'ORG_OWNER',
        organizationId: org.id,
        isActive: true,
      },
    });

    await tx.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        role: 'ORG_OWNER',
        isDefault: true,
        isActive: true,
      },
    });

    return { createdUser: user, orgId: org.id };
  }, { maxWait: 15000, timeout: 60000 });

  // Provision default working schedule, leave types, and standard salary structure in parallel
  await Promise.all([
    prisma.workingSchedule.create({
      data: {
        organizationId: orgId,
        name: 'Standard 40h',
        scheduleType: 'FULL_TIME',
        weeklyHours: 40,
        lines: {
          create: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
            dayOfWeek,
            startMinutes: 540,
            endMinutes: 1080,
            breakMinutes: 60,
          })),
        },
      },
    }),
    prisma.timeOffType.createMany({
      data: [
        { organizationId: orgId, name: 'Casual Leave', code: 'CL', unit: 'DAYS', requiresAllocation: true, allowsRequest: true, color: '#3b82f6' },
        { organizationId: orgId, name: 'Sick Leave', code: 'SL', unit: 'DAYS', requiresAllocation: true, allowsRequest: true, color: '#10b981' },
        { organizationId: orgId, name: 'Privilege Leave', code: 'PL', unit: 'DAYS', requiresAllocation: true, allowsRequest: true, color: '#8b5cf6' },
        { organizationId: orgId, name: 'Leave Without Pay', code: 'LWP', unit: 'DAYS', requiresAllocation: false, allowsRequest: true, color: '#ef4444' },
      ],
    }),
    prisma.salaryStructure.create({
      data: {
        organizationId: orgId,
        name: 'Standard CTC Structure',
        code: 'STD_CTC',
        description: 'Default tenant salary structure (Basic, HRA, Special, PF, PT, Net)',
        isDefault: true,
        isActive: true,
        rules: {
          create: [
            { name: 'Basic Salary', code: 'BASIC', category: 'BASIC', sequence: 10, computationType: 'PERCENTAGE', percentage: 50, baseCode: 'WAGE' },
            { name: 'House Rent Allowance', code: 'HRA', category: 'ALLOWANCE', sequence: 20, computationType: 'PERCENTAGE', percentage: 25, baseCode: 'WAGE' },
            { name: 'Special Allowance', code: 'SPECIAL', category: 'ALLOWANCE', sequence: 30, computationType: 'PERCENTAGE', percentage: 15, baseCode: 'WAGE' },
            { name: 'Conveyance Allowance', code: 'CONVEYANCE', category: 'ALLOWANCE', sequence: 40, computationType: 'PERCENTAGE', percentage: 10, baseCode: 'WAGE' },
            { name: 'Gross Salary', code: 'GROSS', category: 'GROSS', sequence: 50, computationType: 'FORMULA', formula: 'BASIC + HRA + SPECIAL + CONVEYANCE', appearsOnPayslip: false },
            { name: 'Employee PF Contribution', code: 'PF_EE', category: 'DEDUCTION', sequence: 60, computationType: 'PERCENTAGE', percentage: 12, baseCode: 'BASIC' },
            { name: 'Professional Tax', code: 'PT', category: 'DEDUCTION', sequence: 70, computationType: 'FIXED', fixedAmount: 200 },
            { name: 'Net Take-Home Salary', code: 'NET', category: 'NET', sequence: 90, computationType: 'FORMULA', formula: 'GROSS - PF_EE - PT', appearsOnPayslip: false },
          ],
        },
      },
    }),
  ]);

  return formatAuthResponse(createdUser, orgId);
}

export async function switchOrganization(userId, targetOrganizationId) {
  const membership = await prisma.userOrganization.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: targetOrganizationId,
      },
    },
    include: {
      organization: { include: orgInclude },
    },
  });

  if (!membership || !membership.isActive) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have active access to this organisation.');
  }
  if (!membership.organization?.isActive) {
    throw new AppError(403, 'ORG_DEACTIVATED', 'This organisation is currently deactivated.');
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      organizationId: targetOrganizationId,
      role: membership.role,
      employeeId: membership.employeeId,
    },
    include: {
      organization: { include: orgInclude },
      employee: {
        select: { id: true, employeeCode: true, departmentId: true, jobId: true },
      },
    },
  });

  return formatAuthResponse(user, targetOrganizationId);
}

export async function getInvitationPreview(rawToken) {
  const tokenHash = crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
  const invite = await prisma.organizationInvitation.findUnique({
    where: { tokenHash },
    include: {
      organization: { select: { id: true, name: true, code: true, logoUrl: true, isActive: true } },
    },
  });

  if (!invite || invite.status !== 'PENDING' || invite.expiresAt < new Date()) {
    throw new AppError(404, 'INVITE_INVALID', 'This invitation link is invalid or has expired.');
  }
  if (!invite.organization?.isActive) {
    throw new AppError(403, 'ORG_DEACTIVATED', 'This organisation is currently inactive.');
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: invite.email },
    select: { id: true, fullName: true },
  });

  return {
    email: invite.email,
    full_name: invite.fullName || existingUser?.fullName || '',
    role: invite.role,
    organization: {
      id: invite.organization.id,
      name: invite.organization.name,
      code: invite.organization.code,
      logo_url: invite.organization.logoUrl || null,
    },
    account_exists: Boolean(existingUser),
  };
}

export async function acceptInvitation({ token, fullName, password }) {
  const tokenHash = crypto.createHash('sha256').update(String(token || '')).digest('hex');
  const invite = await prisma.organizationInvitation.findUnique({
    where: { tokenHash },
    include: {
      organization: { include: orgInclude },
    },
  });

  if (!invite || invite.status !== 'PENDING' || invite.expiresAt < new Date()) {
    throw new AppError(404, 'INVITE_INVALID', 'This invitation link is invalid or has expired.');
  }

  const resultUser = await prisma.$transaction(async (tx) => {
    let user = await tx.user.findUnique({ where: { email: invite.email } });
    if (user) {
      // Existing user: require valid password confirmation to prevent hijacking
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Please enter your existing account password to join this organisation.');
      }
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          organizationId: invite.organizationId,
          role: invite.role,
        },
        include: { organization: { include: orgInclude }, employee: true },
      });
    } else {
      if (!fullName || fullName.trim().length < 2) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Full name is required to create your account.');
      }
      const passwordHash = await bcrypt.hash(password, 12);
      user = await tx.user.create({
        data: {
          email: invite.email,
          passwordHash,
          fullName: fullName.trim(),
          role: invite.role,
          organizationId: invite.organizationId,
          isActive: true,
        },
        include: { organization: { include: orgInclude }, employee: true },
      });
    }

    // Create linked Employee record if role is EMPLOYEE or self-service staff without employee
    let linkedEmpId = null;
    if (invite.role === 'EMPLOYEE') {
      let emp = await tx.employee.findFirst({
        where: { email: invite.email, organizationId: invite.organizationId },
      });
      if (!emp) {
        const parts = (user.fullName || 'Team Member').trim().split(/\s+/);
        const count = await tx.employee.count({ where: { organizationId: invite.organizationId } });
        emp = await tx.employee.create({
          data: {
            organizationId: invite.organizationId,
            employeeCode: `EMP-${String(count + 1).padStart(3, '0')}`,
            firstName: parts[0] || 'Team',
            lastName: parts.slice(1).join(' ') || 'Member',
            email: invite.email,
            hireDate: new Date(),
            status: 'ACTIVE',
          },
        });
      }
      linkedEmpId = emp.id;
      await tx.user.update({ where: { id: user.id }, data: { employeeId: linkedEmpId } });
      user.employeeId = linkedEmpId;
      user.employee = emp;
    }

    await tx.userOrganization.upsert({
      where: {
        userId_organizationId: {
          userId: user.id,
          organizationId: invite.organizationId,
        },
      },
      update: {
        role: invite.role,
        isActive: true,
        ...(linkedEmpId ? { employeeId: linkedEmpId } : {}),
      },
      create: {
        userId: user.id,
        organizationId: invite.organizationId,
        role: invite.role,
        employeeId: linkedEmpId,
        isDefault: false,
        isActive: true,
      },
    });

    await tx.organizationInvitation.update({
      where: { id: invite.id },
      data: { status: 'ACCEPTED', acceptedAt: new Date() },
    });

    return user;
  }, { maxWait: 10000, timeout: 30000 });

  return formatAuthResponse(resultUser, invite.organizationId);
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

export async function me(userId, activeOrgId = null) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      organization: {
        include: orgInclude,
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

  return formatAuthResponse(user, activeOrgId || user.organizationId);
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

