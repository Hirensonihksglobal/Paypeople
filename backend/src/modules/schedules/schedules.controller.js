import * as schedulesService from './schedules.service.js';
import { resolveTenantId } from '../../shared/tenant.js';

export async function listSchedules(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const { search, page, limit } = req.query;
    const result = await schedulesService.listSchedules({ search, page, limit, organization_id });
    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSchedule(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const schedule = await schedulesService.getScheduleById(req.params.id, organization_id);
    return res.status(200).json({
      success: true,
      data: schedule,
    });
  } catch (err) {
    next(err);
  }
}

export async function createSchedule(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const schedule = await schedulesService.createSchedule({ ...req.body, organization_id });
    return res.status(201).json({
      success: true,
      data: schedule,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateSchedule(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const schedule = await schedulesService.updateSchedule(req.params.id, req.body, organization_id);
    return res.status(200).json({
      success: true,
      data: schedule,
    });
  } catch (err) {
    next(err);
  }
}

export async function assignEmployees(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const { employee_ids } = req.body;
    const schedule = await schedulesService.assignEmployeesToSchedule(req.params.id, employee_ids || [], organization_id);
    return res.status(200).json({
      success: true,
      data: schedule,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteSchedule(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const result = await schedulesService.deleteSchedule(req.params.id, organization_id);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
