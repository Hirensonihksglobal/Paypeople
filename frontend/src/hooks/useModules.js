import { useSelector, useDispatch } from 'react-redux';
import { updateOrganizationModule } from '../store/slices/authSlice.js';
import { api } from '../lib/api.js';

export const DEFAULT_HRMS_SETTINGS = {
  overtimePayEnabled: true,
  overtimeRateType: 'MULTIPLIER',
  overtimeMultiplier: 1.5,
  overtimeFixedHourlyRate: 0,
  overtimeStandardDailyHours: 8,
  overtimeStandardMonthlyDays: 22,
  overtimeRequireApproval: false,
  automaticAttendanceEnabled: false,
  automaticAttendanceDefaultLocation: 'OFFICE',
  workFromHomeEnabled: true,
  workFromOfficeEnabled: true,
  clientLocationEnabled: true,
  otherLocationEnabled: true,
  employeeSelfServiceEnabled: true,
  employeePayslipDownloadEnabled: true,
  performanceReviewEnabled: true,
  companyPoliciesEnabled: true,
  employeeDocumentUploadEnabled: true,
  showBirthdaysOnDashboard: true,
};

export function useModules() {
  const dispatch = useDispatch();
  const organization = useSelector((s) => s.auth.organization);
  const user = useSelector((s) => s.auth.user);

  const modules = organization?.modules || [];
  const rawHrmsSetting = Array.isArray(organization?.settings)
    ? organization.settings.find((s) => s.category === 'hrms')?.config
    : null;
  const hrmsSettings = {
    ...DEFAULT_HRMS_SETTINGS,
    ...(rawHrmsSetting && typeof rawHrmsSetting === 'object' ? rawHrmsSetting : {}),
  };

  function isModuleEnabled(moduleId) {
    if (user?.role === 'SYSTEM_ADMIN') return true;
    if (moduleId === 'dashboard' || moduleId === 'employees') return true;

    const mod = modules.find((m) => m.moduleId === moduleId);
    if (!mod) return true;
    return mod.isEnabled && mod.isAvailable !== false;
  }

  function isHrmsEnabled(flagKey) {
    if (hrmsSettings[flagKey] === false) return false;
    return true;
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
      dispatch(updateOrganizationModule({ moduleId, isEnabled: !isEnabled }));
      throw err;
    }
  }

  return {
    organization,
    modules,
    hrmsSettings,
    isHrmsEnabled,
    isModuleEnabled,
    isSubmoduleEnabled,
    getModuleSettings,
    toggleModule,
    isSystemAdmin: user?.role === 'SYSTEM_ADMIN' || user?.role === 'ADMIN',
    isOrgAdmin: user?.role === 'ORG_ADMIN' || user?.role === 'ADMIN' || user?.role === 'SYSTEM_ADMIN',
  };
}
