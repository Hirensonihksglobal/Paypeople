import * as refService from './references.service.js';
import { AppError } from '../../shared/errors.js';

export async function listReferences(req, res, next) {
  try {
    const employeeId = req.query.employee_id;
    if (!employeeId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'employee_id query parameter is required');
    }
    const items = await refService.listEmployeeReferences({
      employeeId,
      includeArchived: req.query.include_archived === 'true',
      user: req.user,
    });
    return res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function createReference(req, res, next) {
  try {
    const item = await refService.createEmployeeReference(req.body, req.user);
    return res.status(201).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateReference(req, res, next) {
  try {
    const item = await refService.updateEmployeeReference(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function archiveReference(req, res, next) {
  try {
    const archived = req.body?.archived !== undefined ? Boolean(req.body.archived) : true;
    const item = await refService.archiveEmployeeReference(req.params.id, archived, req.user);
    return res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}
