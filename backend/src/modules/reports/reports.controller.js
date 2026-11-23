import * as service from './reports.service.js';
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
