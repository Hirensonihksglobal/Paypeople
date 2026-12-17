import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { getCache, setCache, invalidateCachePattern } from '../../shared/redis.js';

export const DEFAULT_HRMS_SETTINGS = {
  // Overtime rules
  overtimePayEnabled: true,
  overtimeRateType: 'MULTIPLIER', // 'MULTIPLIER' | 'FIXED_HOURLY'
  overtimeMultiplier: 1.5,
  overtimeFixedHourlyRate: 0,
  overtimeStandardDailyHours: 8,
  overtimeStandardMonthlyDays: 22,
  overtimeRequireApproval: false,

  // Attendance & Work Location rules
  automaticAttendanceEnabled: false,
  automaticAttendanceDefaultLocation: 'OFFICE',
  workFromHomeEnabled: true,
  workFromOfficeEnabled: true,
  clientLocationEnabled: true,
  otherLocationEnabled: true,

  // Feature flags
  employeeSelfServiceEnabled: true,
  employeePayslipDownloadEnabled: true,
  performanceReviewEnabled: true,
  companyPoliciesEnabled: true,
  employeeDocumentUploadEnabled: true,
  showBirthdaysOnDashboard: true,
};

const CACHE_PREFIX = 'org:hrms_settings:';

export async function resolveDefaultOrgId(orgId) {
  if (orgId) return orgId;
  const firstOrg = await prisma.organization.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  return firstOrg?.id || null;
}

export async function getOrgHrmsSettings(orgId) {
  const resolvedOrgId = await resolveDefaultOrgId(orgId);
  if (!resolvedOrgId) {
    return { ...DEFAULT_HRMS_SETTINGS };
  }

  const cacheKey = `${CACHE_PREFIX}${resolvedOrgId}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const row = await prisma.organizationSetting.findUnique({
    where: {
      organizationId_category: {
        organizationId: resolvedOrgId,
        category: 'hrms',
      },
    },
  });

  const merged = {
    ...DEFAULT_HRMS_SETTINGS,
    ...(row?.config && typeof row.config === 'object' ? row.config : {}),
  };

  await setCache(cacheKey, merged, 60);
  return merged;
}

export async function updateOrgHrmsSettings(orgId, updates, actorId) {
  const resolvedOrgId = await resolveDefaultOrgId(orgId);
  if (!resolvedOrgId) {
    throw new AppError(400, 'ORG_REQUIRED', 'Organization ID is required');
  }

  const existing = await getOrgHrmsSettings(resolvedOrgId);

  const sanitized = { ...existing };
  const booleanKeys = [
    'overtimePayEnabled',
    'overtimeRequireApproval',
    'automaticAttendanceEnabled',
    'workFromHomeEnabled',
    'workFromOfficeEnabled',
    'clientLocationEnabled',
    'otherLocationEnabled',
    'employeeSelfServiceEnabled',
    'employeePayslipDownloadEnabled',
    'performanceReviewEnabled',
    'companyPoliciesEnabled',
    'employeeDocumentUploadEnabled',
    'showBirthdaysOnDashboard',
  ];

  for (const key of booleanKeys) {
    if (updates[key] !== undefined) {
      sanitized[key] = Boolean(updates[key]);
    }
  }

  if (updates.overtimeRateType !== undefined) {
    if (!['MULTIPLIER', 'FIXED_HOURLY'].includes(updates.overtimeRateType)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'overtimeRateType must be MULTIPLIER or FIXED_HOURLY');
    }
    sanitized.overtimeRateType = updates.overtimeRateType;
  }

  if (updates.overtimeMultiplier !== undefined) {
    const num = Number(updates.overtimeMultiplier);
    if (isNaN(num) || num < 0 || num > 10) {
      throw new AppError(400, 'VALIDATION_ERROR', 'overtimeMultiplier must be between 0 and 10');
    }
    sanitized.overtimeMultiplier = Number(num.toFixed(2));
  }

  if (updates.overtimeFixedHourlyRate !== undefined) {
    const num = Number(updates.overtimeFixedHourlyRate);
    if (isNaN(num) || num < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'overtimeFixedHourlyRate must be non-negative');
    }
    sanitized.overtimeFixedHourlyRate = Number(num.toFixed(2));
  }

  if (updates.overtimeStandardDailyHours !== undefined) {
    const num = Number(updates.overtimeStandardDailyHours);
    if (isNaN(num) || num <= 0 || num > 24) {
      throw new AppError(400, 'VALIDATION_ERROR', 'overtimeStandardDailyHours must be between 1 and 24');
    }
    sanitized.overtimeStandardDailyHours = Number(num.toFixed(2));
  }

  if (updates.overtimeStandardMonthlyDays !== undefined) {
    const num = Number(updates.overtimeStandardMonthlyDays);
    if (isNaN(num) || num <= 0 || num > 31) {
      throw new AppError(400, 'VALIDATION_ERROR', 'overtimeStandardMonthlyDays must be between 1 and 31');
    }
    sanitized.overtimeStandardMonthlyDays = Number(num.toFixed(2));
  }

  if (updates.automaticAttendanceDefaultLocation !== undefined) {
    sanitized.automaticAttendanceDefaultLocation = String(updates.automaticAttendanceDefaultLocation).toUpperCase();
  }

  // Ensure at least one primary work location stays enabled if both WFO & WFH are disabled? Allow admin control, just warn/validate sensibly.
  const saved = await prisma.organizationSetting.upsert({
    where: {
      organizationId_category: {
        organizationId: resolvedOrgId,
        category: 'hrms',
      },
    },
    update: { config: sanitized },
    create: {
      organizationId: resolvedOrgId,
      category: 'hrms',
      config: sanitized,
    },
  });

  // Track changed keys for audit trail
  const changes = {};
  for (const k of Object.keys(sanitized)) {
    if (existing[k] !== sanitized[k]) {
      changes[k] = { from: existing[k], to: sanitized[k] };
    }
  }

  await writeAudit(prisma, {
    actorId,
    action: 'ORG_HRMS_SETTINGS_UPDATED',
    entity: 'organization_setting',
    entityId: saved.id,
    payload: {
      organization_id: resolvedOrgId,
      changes,
    },
  });

  await invalidateCachePattern(`${CACHE_PREFIX}${resolvedOrgId}`);
  return sanitized;
}

export async function assertHrmsFeatureEnabled(orgId, flagKey, message) {
  const settings = await getOrgHrmsSettings(orgId);
  if (settings[flagKey] === false) {
    throw new AppError(
      403,
      'FEATURE_DISABLED',
      message || 'This feature is disabled by your organisation administrator.'
    );
  }
  return settings;
}
