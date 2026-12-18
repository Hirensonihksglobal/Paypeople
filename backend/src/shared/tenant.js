import { AppError } from './errors.js';

/**
 * Returns true strictly for SaaS platform super-admins (not tenant-scoped ORG_OWNER / ORG_ADMIN).
 */
export function isPlatformAdmin(user) {
  return user?.role === 'SYSTEM_ADMIN' || user?.role === 'ADMIN';
}

/**
 * Resolves the active tenant (organizationId) from the authenticated session.
 * Never trusts client-supplied organization_id parameters unless caller is a SaaS platform admin.
 */
export function resolveTenantId(req, { allowPlatformOverride = false, required = true } = {}) {
  const user = req.user;
  if (!user) {
    throw new AppError(401, 'SESSION_INVALID', 'Authentication required');
  }

  let tenantId = user.organizationId || user.organization_id || null;

  if (allowPlatformOverride && isPlatformAdmin(user)) {
    const requested = req.query?.organization_id || req.body?.organization_id || req.params?.orgId;
    if (requested && requested !== 'ALL' && requested !== 'all') {
      tenantId = requested;
    }
  }

  if (required && !tenantId) {
    throw new AppError(403, 'TENANT_REQUIRED', 'No active organisation selected for this session.');
  }

  return tenantId;
}

/**
 * Enforces strict tenant ownership on fetched entities to prevent cross-tenant IDOR.
 * Responds with 404 NOT_FOUND so existence of records in other tenants is never leaked.
 */
export function assertSameTenant(recordOrgId, tenantId, entityName = 'Resource') {
  if (!tenantId || !recordOrgId || recordOrgId !== tenantId) {
    throw new AppError(404, 'NOT_FOUND', `${entityName} not found`);
  }
}
