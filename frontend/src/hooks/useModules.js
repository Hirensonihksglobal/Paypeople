import { useSelector, useDispatch } from 'react-redux';
import { updateOrganizationModule } from '../store/slices/authSlice.js';
import { api } from '../lib/api.js';

export function useModules() {
  const dispatch = useDispatch();
  const organization = useSelector((s) => s.auth.organization);
  const user = useSelector((s) => s.auth.user);

  const modules = organization?.modules || [];

  function isModuleEnabled(moduleId) {
    // System admin sees all features for administration
    if (user?.role === 'SYSTEM_ADMIN') return true;

    // Core modules always enabled
    if (moduleId === 'dashboard' || moduleId === 'employees') return true;

    const mod = modules.find((m) => m.moduleId === moduleId);
    if (!mod) return true; // Default fallback to enabled if not explicitly disabled
    return mod.isEnabled && mod.isAvailable !== false;
  }

  function getModuleSettings(moduleId) {
    const mod = modules.find((m) => m.moduleId === moduleId);
    return mod?.settings || {};
  }

  function isSubmoduleEnabled(moduleId, submoduleId) {
    if (user?.role === 'SYSTEM_ADMIN') return true;
    if (!isModuleEnabled(moduleId)) return false;
    const settings = getModuleSettings(moduleId);
    if (settings[submoduleId] === false) return false;
    return true;
  }

  async function toggleModule(moduleId, isEnabled, settings) {
    dispatch(updateOrganizationModule({ moduleId, isEnabled, settings }));
    try {
      const res = await api.put(`/organizations/current/modules/${moduleId}`, {
        isEnabled,
        settings,
      });
      return res.data;
    } catch (err) {
      // Revert if API failed
      dispatch(updateOrganizationModule({ moduleId, isEnabled: !isEnabled }));
      throw err;
    }
  }

  return {
    organization,
    modules,
    isModuleEnabled,
    isSubmoduleEnabled,
    getModuleSettings,
    toggleModule,
    isSystemAdmin: user?.role === 'SYSTEM_ADMIN' || user?.role === 'ADMIN',
    isOrgAdmin: user?.role === 'ORG_ADMIN' || user?.role === 'ADMIN' || user?.role === 'SYSTEM_ADMIN',
  };
}
