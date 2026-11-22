import * as reimbursementsService from './reimbursements.service.js';

export async function listClaims(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { status, employee_id, category_id, department_id, start_date, end_date, search, view } = req.query;
    const data = await reimbursementsService.listClaims(orgId, {
      status,
      employeeId: employee_id,
      categoryId: category_id,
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

export async function getClaim(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await reimbursementsService.getClaimById(orgId, id, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createClaim(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await reimbursementsService.createClaim(orgId, req.body, req.user);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function managerAction(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await reimbursementsService.managerAction(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function financeAction(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await reimbursementsService.financeAction(orgId, id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getCategories(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await reimbursementsService.getCategories(orgId);
    return res.status(200).json({ success: true, data, categories: data });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await reimbursementsService.createCategory(orgId, req.body);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    const data = await reimbursementsService.updateCategory(orgId, id, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { id } = req.params;
    await reimbursementsService.deleteCategory(orgId, id);
    return res.status(200).json({ success: true, message: 'Category deactivated' });
  } catch (err) {
    next(err);
  }
}

export async function getPolicy(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await reimbursementsService.getPolicy(orgId);
    return res.status(200).json({ success: true, data, policy: data });
  } catch (err) {
    next(err);
  }
}

export async function updatePolicy(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const data = await reimbursementsService.updatePolicy(orgId, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getReports(req, res, next) {
  try {
    const orgId = req.user.organization_id;
    const { start_date, end_date, department_id } = req.query;
    const data = await reimbursementsService.getReimbursementReports(orgId, {
      startDate: start_date,
      endDate: end_date,
      departmentId: department_id,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
