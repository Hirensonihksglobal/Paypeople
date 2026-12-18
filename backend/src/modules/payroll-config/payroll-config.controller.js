import * as service from './payroll-config.service.js';
import { resolveTenantId } from '../../shared/tenant.js';

export async function list(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const structures = await service.listStructures(organizationId);
    res.json({ success: true, data: structures });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const structure = await service.createStructure({ ...req.body, organization_id: organizationId }, req.user.id);
    res.status(201).json({ success: true, data: structure });
  } catch (err) {
    next(err);
  }
}

export async function get(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const structure = await service.getStructure(req.params.id, organizationId);
    res.json({ success: true, data: structure });
  } catch (err) {
    next(err);
  }
}

export async function patch(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const structure = await service.patchStructure(req.params.id, req.body, req.user.id, organizationId);
    res.json({ success: true, data: structure });
  } catch (err) {
    next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const result = await service.deleteStructure(req.params.id, req.user.id, organizationId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function replaceRules(req, res, next) {
  try {
    const organizationId = resolveTenantId(req);
    const structure = await service.replaceRules(req.params.id, req.body, req.user.id, organizationId);
    res.json({ success: true, data: structure });
  } catch (err) {
    next(err);
  }
}
