import { prisma } from '../shared/prisma.js';
import { AppError } from '../shared/errors.js';

// Cache module statuses in memory for 30 seconds per organization to optimize request overhead
const orgModuleCache = new Map();
const CACHE_TTL_MS = 30 * 1000;

export async function getOrgModules(orgId) {
  if (!orgId) return [];
  if (process.env.NODE_ENV === 'test') {
    return prisma.organizationModule.findMany({
      where: { organizationId: orgId },
    });
  }
  const cached = orgModuleCache.get(orgId);
  const now = Date.now();
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.modules;
  }

  const modules = await prisma.organizationModule.findMany({
    where: { organizationId: orgId },
  });

  orgModuleCache.set(orgId, { modules, timestamp: now });
  return modules;
}

export function invalidateOrgModuleCache(orgId) {
  if (orgId) {
    orgModuleCache.delete(orgId);
  } else {
    orgModuleCache.clear();
  }
}

export const requireModule = (moduleId) => async (req, res, next) => {
  try {
    const user = req.user;
    if (!user) {
      return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
    }

    // System Admins and Admins bypass organization module restrictions for platform administration
    if (user.role === 'SYSTEM_ADMIN' || user.role === 'ADMIN') {
      return next();
    }

    const orgId = user.organization_id;
    if (!orgId) {
      return next(); // Legacy or unassigned users fallback gracefully
    }

    const modules = await getOrgModules(orgId);
    const modConfig = modules.find((m) => m.moduleId === moduleId);

    // If module record exists and is marked disabled or unavailable, deny access
    if (modConfig && (!modConfig.isEnabled || !modConfig.isAvailable)) {
      return next(
        new AppError(
          403,
          'MODULE_DISABLED',
          `The ${moduleId} module is not enabled for your organization. Please contact your administrator.`
        )
      );
    }

    // Attach module configuration & subfeature settings to request
    req.activeModule = modConfig || { moduleId, isEnabled: true, settings: {} };
    return next();
  } catch (err) {
    return next(err);
  }
};
