import { AppError } from '../shared/errors.js';

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    const role = req.user?.role;
    if (!role) {
      return next(new AppError(401, 'SESSION_INVALID', 'Authentication required'));
    }
    // SYSTEM_ADMIN and ADMIN have universal administrative access across management routes
    if (role === 'SYSTEM_ADMIN' || role === 'ADMIN' || roles.includes(role)) {
      return next();
    }
    // ORG_ADMIN has admin access within their organization
    if (role === 'ORG_ADMIN' && (roles.includes('ADMIN') || roles.includes('ORG_ADMIN'))) {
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
    if (user.role === 'SYSTEM_ADMIN' || user.role === 'ADMIN' || user.role === 'ORG_ADMIN' || roles.includes(user.role)) {
      return next();
    }
    // Allow if accessing self employee or user record
    if (user.employee_id && user.employee_id === req.params.id) {
      return next();
    }
    if (user.id && user.id === req.params.id) {
      return next();
    }
    return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions for this resource'));
  };
