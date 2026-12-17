import * as perfService from './performance.service.js';

export async function listTemplates(req, res, next) {
  try {
    const items = await perfService.listTemplates(req.user.organization_id, req.user.id);
    return res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function createTemplate(req, res, next) {
  try {
    const template = await perfService.createTemplate(req.user.organization_id, req.body, req.user.id);
    return res.status(201).json({ success: true, data: template });
  } catch (err) {
    next(err);
  }
}

export async function assignReviews(req, res, next) {
  try {
    const rows = await perfService.assignReviews(req.user.organization_id, req.body, req.user);
    return res.status(201).json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function listAssignments(req, res, next) {
  try {
    const items = await perfService.listAssignments({
      orgId: req.user.organization_id,
      employeeId: req.query.employee_id,
      status: req.query.status,
      includeArchived: req.query.include_archived === 'true',
      user: req.user,
    });
    return res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function submitSelfReview(req, res, next) {
  try {
    const item = await perfService.submitSelfReview(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function submitManagerReview(req, res, next) {
  try {
    const item = await perfService.submitManagerReview(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}
