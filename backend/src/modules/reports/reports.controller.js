import * as service from './reports.service.js';
import * as hrmsOverviewService from './hrms-overview.service.js';
import { getCache, setCache } from '../../shared/redis.js';

export async function metrics(req, res, next) {
  try {
    const filters = req.validatedQuery ?? req.query ?? {};
    const cacheKey = `dashboard:metrics:${filters.period_start || 'default'}:${filters.period_end || 'default'}:${filters.department_id || 'all'}:${filters.employee_type || 'all'}`;

    // 1. Check Redis / Memory cache
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ success: true, data: cached, _cached: true });
    }

    // 2. Compute live metrics from database
    const data = await service.getDashboardMetrics(filters);

    // 3. Store in cache (45s TTL for fresh dashboard data)
    await setCache(cacheKey, data, 45);

    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function hrmsOverview(req, res, next) {
  try {
    const filters = req.query ?? {};
    const orgScope = req.user?.organization_id || 'default';
    const cacheKey = `dashboard:hrms_overview:${orgScope}:${req.user?.role}:${req.user?.employee_id || 'none'}:${filters.organization_id || 'self'}:${filters.department_id || 'all'}:${filters.designation_id || 'all'}:${filters.branch || 'all'}:${filters.employee_type || 'all'}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ success: true, data: cached, _cached: true });
    }

    const data = await hrmsOverviewService.getHrmsOverview(filters, req.user);
    await setCache(cacheKey, data, 30);

    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
