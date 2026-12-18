import { AppError } from '../shared/errors.js';

const ORG_ADMIN_ROLES = ['ORG_OWNER', 'ORG_ADMIN'];

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    const role = req.user?.role;
    if (!role) {
      return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
    }
    // SYSTEM_ADMIN and legacy platform ADMIN have universal administrative access
    if (role === 'SYSTEM_ADMIN' || role === 'ADMIN' || roles.includes(role)) {
      return next();
    }
    // ORG_OWNER and ORG_ADMIN share administrative rights inside their own organization
    if (
      ORG_ADMIN_ROLES.includes(role) &&
      (roles.includes('ADMIN') || roles.includes('ORG_ADMIN') || roles.includes('ORG_OWNER'))
    ) {
      return next();
    }
    return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions for this resource'));
  };

export const requireSelfOrRole =
  (...roles) =>
  (req, res, next) => {
    const user = req.user;
    if (!user) {
      return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
    }
    if (
      user.role === 'SYSTEM_ADMIN' ||
      user.role === 'ADMIN' ||
      ORG_ADMIN_ROLES.includes(user.role) ||
      roles.includes(user.role)
    ) {
      return next();
    }
    if (user.employee_id && user.employee_id === req.params.id) {
      return next();
    }
    if (user.id && user.id === req.params.id) {
      return next();
    }
    return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions for this resource'));
  };
