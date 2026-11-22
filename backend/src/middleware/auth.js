import { AppError } from '../shared/errors.js';
import { prisma } from '../shared/prisma.js';

export async function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
  }

  // Ensure organizationId is always synced and populated in session
  if (!req.session.organizationId) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.session.userId },
        select: { organizationId: true, employeeId: true, role: true },
      });
      if (user) {
        let orgId = user.organizationId;
        if (!orgId) {
          const defaultOrg = await prisma.organization.findFirst({
            where: { isActive: true },
            orderBy: { createdAt: 'asc' },
          });
          orgId = defaultOrg?.id || null;
          if (orgId) {
            await prisma.user.update({
              where: { id: req.session.userId },
              data: { organizationId: orgId },
            });
          }
        }
        req.session.organizationId = orgId;
        if (user.employeeId) req.session.employeeId = user.employeeId;
        if (user.role) req.session.role = user.role;
      }
    } catch {
      // Proceed gracefully
    }
  }

  req.user = {
    id: req.session.userId,
    role: req.session.role,
    employee_id: req.session.employeeId || null,
    employeeId: req.session.employeeId || null,
    organization_id: req.session.organizationId || null,
    organizationId: req.session.organizationId || null,
  };

  return next();
}

