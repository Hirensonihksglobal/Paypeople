import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useModules } from '../../hooks/useModules.js';

export default function RequireModule({ moduleId }) {
  const { isModuleEnabled } = useModules();

  if (!isModuleEnabled(moduleId)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
