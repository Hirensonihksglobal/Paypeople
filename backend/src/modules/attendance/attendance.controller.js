import { AppError } from '../../shared/errors.js';
import { resolveTenantId } from '../../shared/tenant.js';
import * as attendanceService from './attendance.service.js';
import * as automationService from './attendance-automation.service.js';

export async function getAttendanceMatrix(req, res, next) {
  try {
    const { start_date, end_date, employee_id, department_id, designation_id, status, work_location, search } = req.query;

    const result = await attendanceService.getAttendanceMatrix({
      start_date,
      end_date,
      employee_id,
      department_id,
      designation_id,
      status,
      work_location,
      search,
      organization_id: resolveTenantId(req),
      manager_employee_id: req.user?.role === 'MANAGER' ? req.user.employee_id : null,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAttendance(req, res, next) {
  try {
    const { employee_id, start_date, end_date, status, source, work_location, search, page, limit } = req.query;

    // Regular EMPLOYEE can only list their own attendance records
    let targetEmployeeId = employee_id;
    let managerEmployeeId = null;
    if (req.user?.role === 'EMPLOYEE') {
      targetEmployeeId = req.user.employee_id || '00000000-0000-0000-0000-000000000000';
    } else if (req.user?.role === 'MANAGER') {
      managerEmployeeId = req.user.employee_id || null;
    }

    const result = await attendanceService.listAttendance({
      employee_id: targetEmployeeId,
      manager_employee_id: managerEmployeeId,
      organization_id: resolveTenantId(req),
      start_date,
      end_date,
      status,
      source,
      work_location,
      search,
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

export async function getAttendance(req, res, next) {
  try {
    const record = await attendanceService.getAttendanceById(req.params.id, resolveTenantId(req));

    // Regular EMPLOYEE can only view their own record
    if (req.user?.role === 'EMPLOYEE' && record.employee_id !== req.user.employee_id) {
      throw new AppError(403, 'FORBIDDEN', 'Access denied to this attendance record');
    }

    return res.status(200).json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function checkIn(req, res, next) {
  try {
    // Object-level authorization: an EMPLOYEE may only ever target their own
    // attendance. A client-supplied employee_id must NOT override the session.
    let employeeId;
    if (req.user?.role === 'EMPLOYEE') {
      employeeId = req.user.employee_id;
    } else {
      employeeId = req.body.employee_id || req.user?.employee_id;
    }
    if (!employeeId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No employee associated with this account');
    }

    const source = req.user?.role === 'EMPLOYEE' ? 'SELF' : (req.body.source || 'HR');

    const record = await attendanceService.checkIn({
      employee_id: employeeId,
      organization_id: resolveTenantId(req),
      check_in_time: req.body.check_in,
      source,
      work_location: req.body.work_location || 'OFFICE',
      work_location_note: req.body.work_location_note || null,
      actorId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function checkOut(req, res, next) {
  try {
    // Same self-scoping rule as check-in (see above).
    let employeeId;
    if (req.user?.role === 'EMPLOYEE') {
      employeeId = req.user.employee_id;
    } else {
      employeeId = req.body.employee_id || req.user?.employee_id;
    }
    if (!employeeId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No employee associated with this account');
    }

    const record = await attendanceService.checkOut({
      employee_id: employeeId,
      organization_id: resolveTenantId(req),
      check_out_time: req.body.check_out,
      work_location: req.body.work_location,
      work_location_note: req.body.work_location_note,
      actorId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function createManualAttendance(req, res, next) {
  try {
    const record = await attendanceService.createManualAttendance({
      ...req.body,
      organization_id: resolveTenantId(req),
      actorId: req.user.id,
    });
    return res.status(201).json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAttendance(req, res, next) {
  try {
    const record = await attendanceService.updateAttendance(req.params.id, {
      ...req.body,
      organization_id: resolveTenantId(req),
      actorId: req.user.id,
      actorRole: req.user.role,
      actorEmployeeId: req.user.employee_id,
    });
    return res.status(200).json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAttendanceReport(req, res, next) {
  try {
    const { period_type, start_date, end_date, work_location, department_id } = req.query;
    const report = await attendanceService.getAttendanceReport({
      period_type,
      start_date,
      end_date,
      work_location,
      department_id,
      organization_id: resolveTenantId(req),
      manager_employee_id: req.user?.role === 'MANAGER' ? req.user.employee_id : null,
    });
    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (err) {
    next(err);
  }
}

export async function runAutoAttendance(req, res, next) {
  try {
    const log = await automationService.runAutomaticAttendance({
      organizationId: resolveTenantId(req, { allowPlatformOverride: true }),
      date: req.body?.date,
      triggerType: 'MANUAL',
      actorId: req.user.id,
    });
    return res.status(200).json({
      success: true,
      data: log,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAutoAttendanceLogs(req, res, next) {
  try {
    const logs = await automationService.listAutomationLogs(
      resolveTenantId(req),
      req.query?.limit
    );
    return res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (err) {
    next(err);
  }
}
