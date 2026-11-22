import * as advancesService from './advances.service.js';

export async function listAdvances(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { status, employee_id, type_id, department_id, start_date, end_date, search, view } = req.query;
    const data = await advancesService.listAdvances(orgId, {
      status,
      employeeId: employee_id,
      typeId: type_id,
      departmentId: department_id,
      startDate: start_date,
      endDate: end_date,
      search,
      view,
      user: req.user,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAdvance(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.getAdvanceById(orgId, id, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createAdvance(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await advancesService.createAdvance(orgId, req.body, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function managerAction(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.managerAction(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function financeAction(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.financeAction(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function disburse(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.disburseAdvance(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function repay(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.repayInstallment(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getTypes(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await advancesService.getAdvanceTypes(orgId);
    return res.status(200).json({ success: true, data, types: data });
  } catch (err) {
    next(err);
  }
}

export async function createType(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await advancesService.createAdvanceType(orgId, req.body);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateType(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await advancesService.updateAdvanceType(orgId, id, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPolicy(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await advancesService.getAdvancePolicy(orgId);
    return res.status(200).json({ success: true, data, policy: data });
  } catch (err) {
    next(err);
  }
}

export async function updatePolicy(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await advancesService.updateAdvancePolicy(orgId, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getReports(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { start_date, end_date, department_id } = req.query;
    const data = await advancesService.getAdvanceReports(orgId, {
      startDate: start_date,
      endDate: end_date,
      departmentId: department_id,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
