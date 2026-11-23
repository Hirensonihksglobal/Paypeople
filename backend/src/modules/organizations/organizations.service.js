import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { MODULE_REGISTRY, validateModuleDependencies } from './modules.registry.js';
import { invalidateOrgModuleCache } from '../../middleware/module-guard.js';

export async function listOrganizations() {
  return prisma.organization.findMany({
    include: {
      _count: {
        select: {
          users: true,
          employees: true,
          departments: true,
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
      code: data.code !== undefined ? data.code : undefined,
      slug: data.slug !== undefined ? data.slug : undefined,
      currency: data.currency !== undefined ? data.currency : undefined,
      timezone: data.timezone !== undefined ? data.timezone : undefined,
      dateFormat: data.dateFormat !== undefined ? data.dateFormat : undefined,
      timeFormat: data.timeFormat !== undefined ? data.timeFormat : undefined,
      weekStartDay: data.weekStartDay !== undefined ? data.weekStartDay : undefined,
      logoUrl: data.logoUrl !== undefined ? data.logoUrl : undefined,
      isActive: data.isActive !== undefined ? data.isActive : undefined,
    },
  });

  invalidateOrgModuleCache(id);
  return updated;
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

  // If enabling, check dependencies
  if (updates.isEnabled === true) {
    const allOrgModules = await prisma.organizationModule.findMany({
      where: { organizationId: orgId },
    });
    const enabledIds = allOrgModules.filter((m) => m.isEnabled).map((m) => m.moduleId);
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
