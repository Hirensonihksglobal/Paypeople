import { AppError } from '../shared/errors.js';
import { prisma } from '../shared/prisma.js';
import { getCache, setCache } from '../shared/redis.js';

export async function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
  }

  // Sync organizationId from User / UserOrganization if absent from session
  if (!req.session.organizationId || !req.session.role) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.session.userId },
        select: { organizationId: true, employeeId: true, role: true, isActive: true },
      });
      if (!user || !user.isActive) {
        return next(new AppError(401, 'SESSION_INVALID', 'User account is inactive or unavailable'));
      }

      let orgId = user.organizationId;
      if (!orgId) {
        const defaultMembership = await prisma.userOrganization.findFirst({
          where: { userId: req.session.userId, isActive: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        });
        orgId = defaultMembership?.organizationId || null;
      }

      req.session.organizationId = orgId;
      if (user.employeeId) req.session.employeeId = user.employeeId;
      if (user.role) req.session.role = user.role;
    } catch {
      // Proceed gracefully if transient DB blip occurs; downstream tenant query will handle
    }
  }

  const organizationId = req.session.organizationId || null;
  const role = req.session.role;

  // Enforce active tenant status (SaaS Super Admin can still inspect suspended orgs if needed)
  if (organizationId && role !== 'SYSTEM_ADMIN' && role !== 'ADMIN') {
    const cacheKey = `org:active:${organizationId}`;
    let isOrgActive = await getCache(cacheKey);
    if (isOrgActive === null) {
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { isActive: true },
      });
      isOrgActive = org ? org.isActive : true;
      await setCache(cacheKey, isOrgActive, 30);
    }
    if (isOrgActive === false) {
      return next(
        new AppError(
          403,
          'ORG_DEACTIVATED',
          'Your organisation workspace has been deactivated. Please contact support.'
        )
      );
    }
  }

  req.user = {
    id: req.session.userId,
    role,
    employee_id: req.session.employeeId || null,
    employeeId: req.session.employeeId || null,
    organization_id: organizationId,
    organizationId,
  };
  req.tenantId = organizationId;

  return next();
}
