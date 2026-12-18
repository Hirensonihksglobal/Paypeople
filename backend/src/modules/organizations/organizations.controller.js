import * as orgService from './organizations.service.js';
import * as hrmsSettingsService from './hrms-settings.service.js';
import { MODULE_REGISTRY } from './modules.registry.js';
import { AppError } from '../../shared/errors.js';
import { prisma } from '../../shared/prisma.js';
import { getCache, setCache, invalidateCachePattern } from '../../shared/redis.js';

async function resolveOrganizationId(req, preferParam = false) {
  const user = req.user;
  let orgId = preferParam
    ? (req.params.id || user?.organization_id || user?.organizationId)
    : (user?.organization_id || user?.organizationId || req.params.id);

  if (!orgId) {
    const defaultOrg = await prisma.organization.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    orgId = defaultOrg?.id || null;
  }
  return orgId;
}

export async function getRegistry(req, res, next) {
  try {
    return res.status(200).json({
      success: true,
      data: MODULE_REGISTRY,
    });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const cached = await getCache('organizations:list');
    if (cached) {
      return res.status(200).json({ success: true, data: cached, _cached: true });
    }
    const orgs = await orgService.listOrganizations();
    await setCache('organizations:list', orgs, 120);
    return res.status(200).json({
      success: true,
      data: orgs,
    });
  } catch (err) {
    next(err);
  }
}

export async function get(req, res, next) {
  try {
    const user = req.user;
    const requestedId = req.params.id;

    // Organization Admin can only view their own organization
    let orgId =
      user.role === 'SYSTEM_ADMIN' || user.role === 'ADMIN'
        ? requestedId || user.organization_id || user.organizationId
        : user.organization_id || user.organizationId;

    if (!orgId) {
      orgId = await resolveOrganizationId(req, false);
    }

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization ID is required');
    }

    const org = await orgService.getOrganizationById(orgId);
    return res.status(200).json({
      success: true,
      data: org,
    });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const org = await orgService.createOrganization(req.body);
    await invalidateCachePattern('organizations:*');
    await invalidateCachePattern('dashboard:*');
    return res.status(201).json({
      success: true,
      data: org,
    });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const user = req.user;
    const isSuperAdmin = user.role === 'SYSTEM_ADMIN' || user.role === 'ADMIN';
    let orgId = isSuperAdmin
      ? req.params.id || user.organization_id || user.organizationId
      : user.organization_id || user.organizationId;

    if (!orgId) {
      orgId = await resolveOrganizationId(req, false);
    }

    const payload = { ...req.body };
    if (!isSuperAdmin) {
      // Tenant admins cannot alter SaaS-level activation or subscription tier/limits
      delete payload.isActive;
      delete payload.subscriptionPlan;
      delete payload.subscription_plan;
      delete payload.subscriptionStatus;
      delete payload.subscription_status;
      delete payload.maxEmployees;
      delete payload.max_employees;
    }

    const updated = await orgService.updateOrganization(orgId, payload);
    await invalidateCachePattern('organizations:*');
    await invalidateCachePattern('dashboard:*');
    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function listInvitations(req, res, next) {
  try {
    const orgId = await resolveOrganizationId(req, false);
    const data = await orgService.listOrgInvitations(orgId);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createInvitation(req, res, next) {
  try {
    const orgId = await resolveOrganizationId(req, false);
    const data = await orgService.createOrgInvitation(orgId, req.body, req.user.id);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function revokeInvitation(req, res, next) {
  try {
    const orgId = await resolveOrganizationId(req, false);
    await orgService.revokeOrgInvitation(orgId, req.params.inviteId);
    return res.status(200).json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
}

export async function getModules(req, res, next) {
  try {
    let orgId = await resolveOrganizationId(req, true);

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization context required');
    }

    const org = await orgService.getOrganizationById(orgId);
    return res.status(200).json({
      success: true,
      data: {
        registry: MODULE_REGISTRY,
        modules: org.modules,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateModule(req, res, next) {
  try {
    const user = req.user;
    const { moduleId } = req.params;
    let orgId = await resolveOrganizationId(req, true);

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization context required');
    }

    const result = await orgService.updateModuleConfig(orgId, moduleId, req.body, user.role);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSettings(req, res, next) {
  try {
    const { category } = req.params;
    let orgId = await resolveOrganizationId(req, false);

    if (!orgId) {
      return res.status(200).json({
        success: true,
        data: {},
      });
    }

    const config = await orgService.getOrganizationSettings(orgId, category);
    return res.status(200).json({
      success: true,
      data: config || {},
    });
  } catch (err) {
    next(err);
  }
}

export async function saveSettings(req, res, next) {
  try {
    const { category } = req.params;
    let orgId = await resolveOrganizationId(req, false);

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization context required');
    }

    const result = await orgService.saveOrganizationSettings(orgId, category, req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listCustomFields(req, res, next) {
  try {
    let orgId = await resolveOrganizationId(req, false);

    if (!orgId) {
      return res.status(200).json({
        success: true,
        data: [],
      });
    }

    const fields = await orgService.listCustomFields(orgId);
    return res.status(200).json({
      success: true,
      data: fields,
    });
  } catch (err) {
    next(err);
  }
}

export async function saveCustomField(req, res, next) {
  try {
    let orgId = await resolveOrganizationId(req, false);

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization context required');
    }

    const field = await orgService.saveCustomField(orgId, req.body);
    return res.status(200).json({
      success: true,
      data: field,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomField(req, res, next) {
  try {
    let orgId = await resolveOrganizationId(req, false);

    if (!orgId) {
      throw new AppError(400, 'ORG_REQUIRED', 'Organization context required');
    }

    const { fieldId } = req.params;
    await orgService.deleteCustomField(orgId, fieldId);
    return res.status(200).json({
      success: true,
      data: { id: fieldId },
    });
  } catch (err) {
    next(err);
  }
}

export async function getHrmsSettings(req, res, next) {
  try {
    const orgId = await resolveOrganizationId(req, Boolean(req.params.id));
    const config = await hrmsSettingsService.getOrgHrmsSettings(orgId);
    return res.status(200).json({
      success: true,
      data: config,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateHrmsSettings(req, res, next) {
  try {
    const orgId = await resolveOrganizationId(req, Boolean(req.params.id));
    const updated = await hrmsSettingsService.updateOrgHrmsSettings(orgId, req.body, req.user?.id);
    await invalidateCachePattern('organizations:*');
    await invalidateCachePattern('dashboard:*');
    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
