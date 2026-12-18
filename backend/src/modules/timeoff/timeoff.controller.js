import { AppError } from '../../shared/errors.js';
import { resolveTenantId } from '../../shared/tenant.js';
import * as timeoffService from './timeoff.service.js';

export async function listTypes(req, res, next) {
  try {
    const types = await timeoffService.listTypes({ organization_id: resolveTenantId(req) });
    return res.status(200).json({ success: true, data: types });
  } catch (err) {
    next(err);
  }
}

export async function createType(req, res, next) {
  try {
    const type = await timeoffService.createType(req.body, req.user.id, resolveTenantId(req));
    return res.status(201).json({ success: true, data: type });
  } catch (err) {
    next(err);
  }
}

export async function listAllocations(req, res, next) {
  try {
    const { employee_id, type_id, status } = req.query;

    let targetEmployeeId = employee_id;
    if (req.user?.role === 'EMPLOYEE') {
      targetEmployeeId = req.user.employee_id || '00000000-0000-0000-0000-000000000000';
    }

    const allocations = await timeoffService.listAllocations({
      employee_id: targetEmployeeId,
      type_id,
      status,
      organization_id: resolveTenantId(req),
    });

    return res.status(200).json({ success: true, data: allocations });
  } catch (err) {
    next(err);
  }
}

export async function createAllocation(req, res, next) {
  try {
    const allocation = await timeoffService.createAllocation(req.body, req.user.id, resolveTenantId(req));
    return res.status(201).json({ success: true, data: allocation });
  } catch (err) {
    next(err);
  }
}

export async function listRequests(req, res, next) {
  try {
    const { employee_id, type_id, status, date_from, date_to } = req.query;

    let targetEmployeeId = employee_id;
    if (req.user?.role === 'EMPLOYEE') {
      targetEmployeeId = req.user.employee_id || '00000000-0000-0000-0000-000000000000';
    }

    const requests = await timeoffService.listRequests({
      employee_id: targetEmployeeId,
      type_id,
      status,
      date_from,
      date_to,
      organization_id: resolveTenantId(req),
    });

    return res.status(200).json({ success: true, data: requests });
  } catch (err) {
    next(err);
  }
}

export async function createRequest(req, res, next) {
  try {
    let employeeId = req.body.employee_id;
    if (req.user?.role === 'EMPLOYEE' || !employeeId) {
      employeeId = req.user.employee_id;
    }

    if (!employeeId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No employee associated with this account');
    }

    const request = await timeoffService.createRequest(
      { ...req.body, employee_id: employeeId },
      req.user
    );

    return res.status(201).json({ success: true, data: request });
  } catch (err) {
    next(err);
  }
}

// Shared handler for both the legacy PATCH routes and the contract's
// POST /requests/:id/status-changes - one canonical service implementation.
export async function approveRequest(req, res, next) {
  try {
    const result = await timeoffService.approveRequest(req.params.id, req.user);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function refuseRequest(req, res, next) {
  try {
    const result = await timeoffService.refuseRequest(
      req.params.id,
      req.user,
      req.body.refusal_reason
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function statusChange(req, res, next) {
  try {
    const result =
      req.body.action === 'APPROVE'
        ? await timeoffService.approveRequest(req.params.id, req.user)
        : await timeoffService.refuseRequest(req.params.id, req.user, null);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function cancelRequest(req, res, next) {
  try {
    const result = await timeoffService.cancelRequest(req.params.id, req.user, req.body?.cancel_reason);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

// ─── MANAGER APPROVALS ────────────────────────────────────────────────────────

export async function getPendingApprovals(req, res, next) {
  try {
    const results = await timeoffService.getPendingApprovalsForManager(
      req.user,
      resolveTenantId(req)
    );
    return res.status(200).json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
}

// ─── LEAVE BALANCE REPORT & LEDGER ────────────────────────────────────────────

export async function getLeaveBalanceReport(req, res, next) {
  try {
    const { period_start, period_end, employee_id, department_id, type_id, status } = req.query;
    const result = await timeoffService.getLeaveBalanceReport({
      period_start,
      period_end,
      employee_id,
      department_id,
      type_id,
      status,
      organization_id: resolveTenantId(req),
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function getEmployeeLeaveLedger(req, res, next) {
  try {
    const { type_id, start_date, end_date } = req.query;
    let employeeId = req.params.employeeId;

    if (req.user?.role === 'EMPLOYEE' && employeeId !== req.user.employee_id) {
      throw new AppError(403, 'FORBIDDEN', 'Access denied to this employee ledger');
    }

    const result = await timeoffService.getEmployeeLeaveLedger(employeeId, {
      type_id,
      start_date,
      end_date,
      organization_id: resolveTenantId(req),
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function adjustLeaveBalance(req, res, next) {
  try {
    const result = await timeoffService.adjustLeaveBalance({
      ...req.body,
      actorId: req.user.id,
      organization_id: resolveTenantId(req),
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

// ─── ACCRUAL POLICIES ─────────────────────────────────────────────────────────

export async function listLeavePolicies(req, res, next) {
  try {
    const policies = await timeoffService.listLeavePolicies({
      organization_id: resolveTenantId(req),
    });
    return res.status(200).json({ success: true, data: policies });
  } catch (err) {
    next(err);
  }
}

export async function getLeavePolicy(req, res, next) {
  try {
    const policy = await timeoffService.getLeavePolicyById(req.params.id, resolveTenantId(req));
    return res.status(200).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
}

export async function createLeavePolicy(req, res, next) {
  try {
    const policy = await timeoffService.createLeavePolicy(
      { ...req.body, organization_id: resolveTenantId(req) },
      req.user.id
    );
    return res.status(201).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
}

export async function updateLeavePolicy(req, res, next) {
  try {
    const policy = await timeoffService.updateLeavePolicy(
      req.params.id,
      req.body,
      req.user.id,
      resolveTenantId(req)
    );
    return res.status(200).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
}

export async function deleteLeavePolicy(req, res, next) {
  try {
    await timeoffService.deleteLeavePolicy(req.params.id, req.user.id, resolveTenantId(req));
    return res.status(200).json({ success: true, message: 'Policy deactivated' });
  } catch (err) {
    next(err);
  }
}

export async function previewAccrualCalculation(req, res, next) {
  try {
    const result = await timeoffService.previewAccrualCalculation(req.body);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function runLeaveAccrualScheduler(req, res, next) {
  try {
    const result = await timeoffService.runLeaveAccrualScheduler({
      target_month: req.body?.target_month,
      organization_id: resolveTenantId(req),
      actorId: req.user.id,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
