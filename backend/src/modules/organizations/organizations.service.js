import crypto from 'node:crypto';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { MODULE_REGISTRY, validateModuleDependencies } from './modules.registry.js';
import { invalidateOrgModuleCache } from '../../middleware/module-guard.js';
import { delCache } from '../../shared/redis.js';

export async function listOrganizations() {
  return prisma.organization.findMany({
    include: {
      _count: {
        select: {
          users: true,
          employees: true,
          departments: true,
          payruns: true,
        },
      },
      modules: {
        select: {
          moduleId: true,
          isEnabled: true,
          isAvailable: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getOrganizationById(id) {
  const org = await prisma.organization.findUnique({
    where: { id },
    include: {
      modules: true,
      settings: true,
      customFields: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      _count: {
        select: {
          users: true,
          employees: true,
          departments: true,
        },
      },
    },
  });

  if (!org) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organization not found');
  }

  return org;
}

export async function createOrganization(data) {
  const { name, code, slug, currency, timezone, dateFormat, timeFormat, weekStartDay } = data;

  const existingCode = await prisma.organization.findUnique({ where: { code } });
  if (existingCode) {
    throw new AppError(409, 'CODE_EXISTS', 'An organization with this code already exists');
  }

  const existingSlug = await prisma.organization.findUnique({ where: { slug } });
  if (existingSlug) {
    throw new AppError(409, 'SLUG_EXISTS', 'An organization with this URL slug already exists');
  }

  // Create organization in transaction with all registered modules enabled by default
  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name,
        code,
        slug,
        currency: currency || 'INR',
        timezone: timezone || 'Asia/Kolkata',
        dateFormat: dateFormat || 'YYYY-MM-DD',
        timeFormat: timeFormat || 'HH:mm',
        weekStartDay: weekStartDay || 1,
      },
    });

    const moduleRows = MODULE_REGISTRY.map((mod) => ({
      organizationId: org.id,
      moduleId: mod.id,
      isEnabled: mod.defaultEnabled,
      isAvailable: true,
      settings: {},
    }));

    await tx.organizationModule.createMany({
      data: moduleRows,
    });

    // Default settings
    await tx.organizationSetting.createMany({
      data: [
        {
          organizationId: org.id,
          category: 'dashboard',
          config: {
            visibleWidgets: ['kpiCards', 'payrollTrends', 'recentPayruns', 'attendanceSummary'],
          },
        },
        {
          organizationId: org.id,
          category: 'menu',
          config: {
            hiddenItems: [],
          },
        },
      ],
    });

    return org;
  });
}

export async function updateOrganization(id, data) {
  const org = await prisma.organization.findUnique({ where: { id } });
  if (!org) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organization not found');
  }

  // If code is updated, verify uniqueness
  if (data.code && data.code !== org.code) {
    const existingCode = await prisma.organization.findUnique({ where: { code: data.code } });
    if (existingCode && existingCode.id !== id) {
      throw new AppError(409, 'CODE_EXISTS', 'An organization with this code already exists');
    }
  }

  // If slug is updated, verify uniqueness
  if (data.slug && data.slug !== org.slug) {
    const existingSlug = await prisma.organization.findUnique({ where: { slug: data.slug } });
    if (existingSlug && existingSlug.id !== id) {
      throw new AppError(409, 'SLUG_EXISTS', 'An organization with this slug already exists');
    }
  }

  const updated = await prisma.organization.update({
    where: { id },
    data: {
      name: data.name !== undefined ? data.name : undefined,
      legalName: data.legalName !== undefined ? data.legalName : (data.legal_name !== undefined ? data.legal_name : undefined),
      code: data.code !== undefined ? data.code : undefined,
      slug: data.slug !== undefined ? data.slug : undefined,
      email: data.email !== undefined ? data.email : undefined,
      phone: data.phone !== undefined ? data.phone : undefined,
      website: data.website !== undefined ? data.website : undefined,
      registeredAddress: data.registeredAddress !== undefined ? data.registeredAddress : (data.registered_address !== undefined ? data.registered_address : undefined),
      officeAddress: data.officeAddress !== undefined ? data.officeAddress : (data.office_address !== undefined ? data.office_address : undefined),
      gstin: data.gstin !== undefined ? data.gstin : undefined,
      panNumber: data.panNumber !== undefined ? data.panNumber : (data.pan_number !== undefined ? data.pan_number : undefined),
      tanNumber: data.tanNumber !== undefined ? data.tanNumber : (data.tan_number !== undefined ? data.tan_number : undefined),
      cinNumber: data.cinNumber !== undefined ? data.cinNumber : (data.cin_number !== undefined ? data.cin_number : undefined),
      bankName: data.bankName !== undefined ? data.bankName : (data.bank_name !== undefined ? data.bank_name : undefined),
      bankAccountNumber: data.bankAccountNumber !== undefined ? data.bankAccountNumber : (data.bank_account_number !== undefined ? data.bank_account_number : undefined),
      bankIfscCode: data.bankIfscCode !== undefined ? data.bankIfscCode : (data.bank_ifsc_code !== undefined ? data.bank_ifsc_code : undefined),
      bankBranch: data.bankBranch !== undefined ? data.bankBranch : (data.bank_branch !== undefined ? data.bank_branch : undefined),
      currency: data.currency !== undefined ? data.currency : undefined,
      timezone: data.timezone !== undefined ? data.timezone : undefined,
      dateFormat: data.dateFormat !== undefined ? data.dateFormat : undefined,
      timeFormat: data.timeFormat !== undefined ? data.timeFormat : undefined,
      weekStartDay: data.weekStartDay !== undefined ? Number(data.weekStartDay) : undefined,
      financialYearStartMonth: data.financialYearStartMonth !== undefined ? Number(data.financialYearStartMonth) : (data.financial_year_start_month !== undefined ? Number(data.financial_year_start_month) : undefined),
      workingDays: data.workingDays !== undefined ? data.workingDays : (data.working_days !== undefined ? data.working_days : undefined),
      weeklyOffDays: data.weeklyOffDays !== undefined ? data.weeklyOffDays : (data.weekly_off_days !== undefined ? data.weekly_off_days : undefined),
      logoUrl: data.logoUrl !== undefined ? data.logoUrl : (data.logo_url !== undefined ? data.logo_url : undefined),
      isActive: data.isActive !== undefined ? data.isActive : undefined,
      subscriptionPlan: data.subscriptionPlan !== undefined ? data.subscriptionPlan : (data.subscription_plan !== undefined ? data.subscription_plan : undefined),
      subscriptionStatus: data.subscriptionStatus !== undefined ? data.subscriptionStatus : (data.subscription_status !== undefined ? data.subscription_status : undefined),
      maxEmployees: data.maxEmployees !== undefined ? Number(data.maxEmployees) : (data.max_employees !== undefined ? Number(data.max_employees) : undefined),
    },
  });

  invalidateOrgModuleCache(id);
  await delCache(`org:active:${id}`);
  return updated;
}

export async function listOrgInvitations(orgId) {
  const rows = await prisma.organizationInvitation.findMany({
    where: { organizationId: orgId },
    include: {
      inviter: { select: { id: true, fullName: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    full_name: r.fullName,
    role: r.role,
    status: r.status === 'PENDING' && r.expiresAt < new Date() ? 'EXPIRED' : r.status,
    invited_by: r.inviter ? { id: r.inviter.id, full_name: r.inviter.fullName } : null,
    expires_at: r.expiresAt,
    accepted_at: r.acceptedAt,
    created_at: r.createdAt,
  }));
}

export async function createOrgInvitation(orgId, { email, full_name, role }, actorId) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Email is required');
  }
  if (role === 'SYSTEM_ADMIN' || role === 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Cannot invite a platform administrator role.');
  }

  // Revoke previous pending invites for the same email in this org
  await prisma.organizationInvitation.updateMany({
    where: { organizationId: orgId, email: normalizedEmail, status: 'PENDING' },
    data: { status: 'REVOKED' },
  });

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invite = await prisma.organizationInvitation.create({
    data: {
      organizationId: orgId,
      email: normalizedEmail,
      fullName: full_name?.trim() || null,
      role: role || 'EMPLOYEE',
      tokenHash,
      status: 'PENDING',
      invitedBy: actorId || null,
      expiresAt,
    },
  });

  return {
    id: invite.id,
    email: invite.email,
    full_name: invite.fullName,
    role: invite.role,
    status: invite.status,
    expires_at: invite.expiresAt,
    invite_token: rawToken,
    invite_path: `/accept-invite?token=${rawToken}`,
  };
}

export async function revokeOrgInvitation(orgId, inviteId) {
  const invite = await prisma.organizationInvitation.findFirst({
    where: { id: inviteId, organizationId: orgId },
  });
  if (!invite) {
    throw new AppError(404, 'NOT_FOUND', 'Invitation not found');
  }
  await prisma.organizationInvitation.update({
    where: { id: invite.id },
    data: { status: 'REVOKED' },
  });
  return { revoked: true };
}

export async function updateModuleConfig(orgId, moduleId, updates, actorRole) {
  const existing = await prisma.organizationModule.findUnique({
    where: { organizationId_moduleId: { organizationId: orgId, moduleId } },
  });

  const isSystemAdmin = actorRole === 'SYSTEM_ADMIN' || actorRole === 'ADMIN';

  // System Admin controls isAvailable and isEnabled.
  // Org Admin cannot enable a module if isAvailable is false.
  if (updates.isEnabled === true && existing && !existing.isAvailable && !isSystemAdmin) {
    throw new AppError(
      403,
      'MODULE_LOCKED',
      'This module has not been made available by the System Administrator.'
    );
  }

  // If enabling, check dependencies (respecting defaultEnabled/core modules without explicit rows)
  if (updates.isEnabled === true) {
    const allOrgModules = await prisma.organizationModule.findMany({
      where: { organizationId: orgId },
    });
    const byId = new Map(allOrgModules.map((m) => [m.moduleId, m]));
    const enabledIds = MODULE_REGISTRY.filter((reg) => {
      const saved = byId.get(reg.id);
      return saved ? saved.isEnabled : Boolean(reg.isCore || reg.defaultEnabled);
    }).map((reg) => reg.id);
    if (!enabledIds.includes(moduleId)) {
      enabledIds.push(moduleId);
    }
    const missing = validateModuleDependencies(enabledIds);
    if (missing.length > 0) {
      const depIssues = missing.filter((m) => m.module === moduleId);
      if (depIssues.length > 0) {
        throw new AppError(
          400,
          'MISSING_DEPENDENCY',
          `Cannot enable ${depIssues[0].moduleName}. It requires ${depIssues[0].dependencyName} to be enabled first.`
        );
      }
    }
  }

  const moduleData = {
    isEnabled: updates.isEnabled !== undefined ? updates.isEnabled : existing?.isEnabled,
    settings: updates.settings !== undefined ? updates.settings : existing?.settings || {},
  };

  // Only System Admin can change isAvailable
  if (isSystemAdmin && updates.isAvailable !== undefined) {
    moduleData.isAvailable = updates.isAvailable;
    // If System Admin revokes availability, module is also disabled
    if (updates.isAvailable === false) {
      moduleData.isEnabled = false;
    }
  }

  const result = await prisma.organizationModule.upsert({
    where: { organizationId_moduleId: { organizationId: orgId, moduleId } },
    update: moduleData,
    create: {
      organizationId: orgId,
      moduleId,
      isEnabled: moduleData.isEnabled ?? true,
      isAvailable: moduleData.isAvailable ?? true,
      settings: moduleData.settings ?? {},
    },
  });

  invalidateOrgModuleCache(orgId);
  return result;
}

export async function getOrganizationSettings(orgId, category) {
  if (!orgId) return null;
  const setting = await prisma.organizationSetting.findUnique({
    where: { organizationId_category: { organizationId: orgId, category } },
  });
  return setting ? setting.config : null;
}

export async function saveOrganizationSettings(orgId, category, config) {
  if (!orgId) throw new AppError(400, 'ORG_REQUIRED', 'Organization ID is required');
  const result = await prisma.organizationSetting.upsert({
    where: { organizationId_category: { organizationId: orgId, category } },
    update: { config },
    create: {
      organizationId: orgId,
      category,
      config,
    },
  });
  return result;
}

export async function listCustomFields(orgId, entityType = 'employee') {
  if (!orgId) return [];
  return prisma.customField.findMany({
    where: { organizationId: orgId, entityType, isActive: true },
    orderBy: { displayOrder: 'asc' },
  });
}

export async function saveCustomField(orgId, fieldData) {
  if (!orgId) throw new AppError(400, 'ORG_REQUIRED', 'Organization ID is required');
  const { id, fieldName, fieldLabel, fieldType, isRequired, options, section, displayOrder } = fieldData;
  const cleanName = (fieldName || '').toLowerCase().replace(/[^a-z0-9_]/g, '_');

  if (id) {
    return prisma.customField.update({
      where: { id },
      data: {
        fieldLabel,
        fieldType,
        isRequired: !!isRequired,
        options: options || null,
        section: section || 'additional',
        displayOrder: displayOrder !== undefined ? displayOrder : 0,
        isActive: true,
      },
    });
  }

  return prisma.customField.upsert({
    where: {
      organizationId_entityType_fieldName: {
        organizationId: orgId,
        entityType: 'employee',
        fieldName: cleanName,
      },
    },
    update: {
      fieldLabel,
      fieldType: fieldType || 'text',
      isRequired: !!isRequired,
      options: options || null,
      section: section || 'additional',
      displayOrder: displayOrder !== undefined ? displayOrder : 0,
      isActive: true,
    },
    create: {
      organizationId: orgId,
      entityType: 'employee',
      fieldName: cleanName,
      fieldLabel,
      fieldType: fieldType || 'text',
      isRequired: !!isRequired,
      options: options || null,
      section: section || 'additional',
      displayOrder: displayOrder !== undefined ? displayOrder : 0,
      isActive: true,
    },
  });
}

export async function deleteCustomField(orgId, fieldId) {
  if (!orgId) return;
  return prisma.customField.updateMany({
    where: { id: fieldId, organizationId: orgId },
    data: { isActive: false },
  });
}
