import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { saveReturnPath } from '../../lib/navigation.js';

export default function RequireRole({ roles, children }) {
  const user = useSelector((s) => s.auth.user);
  const location = useLocation();

  if (!user) {
    saveReturnPath(location.pathname + location.search);
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Platform ADMIN / SYSTEM_ADMIN has full access across all routes
  if (user.role === 'ADMIN' || user.role === 'SYSTEM_ADMIN') {
    return children ? children : <Outlet />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children ? children : <Outlet />;
}
