import * as policyService from './policies.service.js';

export async function listPolicies(req, res, next) {
  try {
    const items = await policyService.listPolicies({
      orgId: req.user.organization_id,
      category: req.query.category,
      search: req.query.search,
      status: req.query.status,
      user: req.user,
    });
    return res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function createPolicy(req, res, next) {
  try {
    const policy = await policyService.createPolicy({
      orgId: req.user.organization_id,
      data: req.body,
      file: req.file,
      user: req.user,
    });
    return res.status(201).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
}

export async function updatePolicy(req, res, next) {
  try {
    const policy = await policyService.updatePolicyVersion({
      policyId: req.params.id,
      data: req.body,
      file: req.file,
      user: req.user,
    });
    return res.status(200).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
}

export async function acknowledgePolicy(req, res, next) {
  try {
    const ack = await policyService.acknowledgePolicy({
      policyId: req.params.id,
      user: req.user,
      ipAddress: req.ip,
    });
    return res.status(201).json({ success: true, data: ack });
  } catch (err) {
    next(err);
  }
}

export async function getAcknowledgements(req, res, next) {
  try {
    const report = await policyService.getPolicyAcknowledgements(req.params.id, req.user);
    return res.status(200).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

export async function downloadPolicyPdf(req, res, next) {
  try {
    const { buffer, originalName } = await policyService.getPolicyPdfStreamData({
      policyId: req.params.id,
      versionNumber: req.query.version,
      user: req.user,
    });
    const safeFilename = String(originalName || 'policy.pdf').replace(/["\r\n]/g, '_');
    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    return res.end(buffer);
  } catch (err) {
    next(err);
  }
}
