import * as auditService from './audit.service.js';
import { resolveTenantId } from '../../shared/tenant.js';

export async function listAuditLogs(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const { action, entity, actor_id, search, start_date, end_date, page, limit } = req.query;

    const result = await auditService.listAuditLogs({
      organization_id,
      action,
      entity,
      actor_id,
      search,
      start_date,
      end_date,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
}
